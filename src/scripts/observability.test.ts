import { describe, it, expect } from 'vitest';
import { buildTrendChart, buildTrendAxisLabels, nearestPointIndex, CHART_WIDTH, CHART_HEIGHT, CHART_PAD_TOP, statusForBlockRate, statusForLatency, formatAgoLabel } from './observability';

describe('buildTrendChart', () => {
  it('scales both series against the max of either series (not their sum)', () => {
    const result = buildTrendChart([
      { date: '2026-07-01', chatCount: 0, idpCount: 0 },
      { date: '2026-07-02', chatCount: 10, idpCount: 2 },
    ]);
    expect(result.maxCount).toBe(10);
    // Second point's chat value is the max -> sits at the top (y = CHART_PAD_TOP)
    expect(result.points[1].chatY).toBe(CHART_PAD_TOP);
    // First point's chat value is 0 -> sits at the bottom (y = CHART_HEIGHT)
    expect(result.points[0].chatY).toBe(CHART_HEIGHT);
    // idp=2 of max=10 -> 20% up from the bottom
    const usable = CHART_HEIGHT - CHART_PAD_TOP;
    expect(result.points[1].idpY).toBeCloseTo(CHART_PAD_TOP + (1 - 2 / 10) * usable, 1);
  });

  it('spaces x coordinates evenly across CHART_WIDTH', () => {
    const series = Array.from({ length: 4 }, (_, i) => ({ date: `d${i}`, chatCount: 1, idpCount: 1 }));
    const result = buildTrendChart(series);
    expect(result.points.map((p) => p.x)).toEqual([0, CHART_WIDTH / 3, (CHART_WIDTH / 3) * 2, CHART_WIDTH]);
  });

  it('treats an all-zero series as maxCount=1 (avoids division by zero)', () => {
    const result = buildTrendChart([{ date: '2026-07-01', chatCount: 0, idpCount: 0 }]);
    expect(result.maxCount).toBe(1);
    expect(result.points[0].chatY).toBe(CHART_HEIGHT);
  });

  it('builds closed-polygon area strings ending at the two bottom corners', () => {
    const result = buildTrendChart([{ date: '2026-07-01', chatCount: 1, idpCount: 1 }]);
    expect(result.chatArea.endsWith(`${CHART_WIDTH},${CHART_HEIGHT} 0,${CHART_HEIGHT}`)).toBe(true);
  });
});

describe('buildTrendAxisLabels', () => {
  const dailySeries = Array.from({ length: 14 }, (_, i) => ({
    date: `2026-07-${String(i + 1).padStart(2, '0')}`,
    chatCount: i, // strictly increasing -> unambiguous peak on the last day
    idpCount: i === 2 ? 7 : 0, // single spike on the third day
  }));
  const chart = buildTrendChart(dailySeries);
  const axis = buildTrendAxisLabels(chart);

  it('picks 4 evenly spaced date labels including the first and last day', () => {
    expect(axis.dateLabels.map((l) => l.text)).toEqual(['7/1', '7/5', '7/10', '7/14']);
    expect(axis.dateLabels[0].xPercent).toBe(0);
    expect(axis.dateLabels[axis.dateLabels.length - 1].xPercent).toBe(100);
  });

  it('flags the date label matching the overall highest value as that series\' peak day', () => {
    // chat's peak (13) beats idp's peak (7), and index 13 ("7/14") is
    // already one of the 4 evenly-spaced labels, so no swap is needed.
    expect(axis.dateLabels.map((l) => l.peakSeries)).toEqual([null, null, null, 'chat']);
  });

  it('swaps the closest evenly-spaced label for the peak day when the peak falls elsewhere', () => {
    const series = Array.from({ length: 14 }, (_, i) => ({
      date: `2026-07-${String(i + 1).padStart(2, '0')}`,
      chatCount: 0,
      idpCount: i === 6 ? 50 : 0, // spike on day index 6 ("7/7"), not one of {0,4,9,13}
    }));
    const swapChart = buildTrendChart(series);
    const swapAxis = buildTrendAxisLabels(swapChart);
    // Index 4 ("7/5") was closest to index 6 among {0,4,9,13} -> replaced.
    expect(swapAxis.dateLabels.map((l) => l.text)).toEqual(['7/1', '7/7', '7/10', '7/14']);
    expect(swapAxis.dateLabels.map((l) => l.peakSeries)).toEqual([null, 'idp', null, null]);
  });

  it('builds 5 evenly-spaced y-axis ticks from the chart max down to 0', () => {
    expect(axis.yAxisTicks.map((t) => t.value)).toEqual([13, 10, 7, 3, 0]);
    expect(axis.yAxisTicks[0].yPercent).toBeCloseTo((CHART_PAD_TOP / CHART_HEIGHT) * 100, 5);
    expect(axis.yAxisTicks[axis.yAxisTicks.length - 1].yPercent).toBe(100);
  });

  it('labels the highest point of each series independently, not the combined total', () => {
    expect(axis.chatPeak?.text).toBe('13');
    expect(axis.chatPeak?.xPercent).toBeCloseTo(100, 5);
    expect(axis.chatPeak?.index).toBe(13);
    expect(axis.idpPeak?.text).toBe('7');
    expect(axis.idpPeak?.xPercent).toBeCloseTo((2 / 13) * 100, 5);
    expect(axis.idpPeak?.index).toBe(2);
  });

  it('omits a series peak label entirely when that series is all zero', () => {
    const flatIdp = buildTrendChart([
      { date: '2026-07-01', chatCount: 5, idpCount: 0 },
      { date: '2026-07-02', chatCount: 3, idpCount: 0 },
    ]);
    const flatAxis = buildTrendAxisLabels(flatIdp);
    expect(flatAxis.chatPeak?.text).toBe('5');
    expect(flatAxis.idpPeak).toBeNull();
  });

  it('deduplicates label indices for very short series instead of repeating the same day', () => {
    const short = buildTrendChart([{ date: '2026-07-01', chatCount: 1, idpCount: 1 }]);
    const shortAxis = buildTrendAxisLabels(short);
    expect(shortAxis.dateLabels).toHaveLength(1);
    expect(shortAxis.dateLabels[0].text).toBe('7/1');
  });
});

describe('nearestPointIndex', () => {
  it('maps the left and right edges to the first and last index', () => {
    expect(nearestPointIndex(0, 14)).toBe(0);
    expect(nearestPointIndex(1, 14)).toBe(13);
  });

  it('rounds to the nearest index for a fraction in between', () => {
    expect(nearestPointIndex(0.5, 14)).toBe(7); // 0.5 * 13 = 6.5 -> rounds to 7
  });

  it('clamps out-of-range fractions instead of returning an invalid index', () => {
    expect(nearestPointIndex(-0.2, 14)).toBe(0);
    expect(nearestPointIndex(1.3, 14)).toBe(13);
  });

  it('always returns 0 for a single-point series', () => {
    expect(nearestPointIndex(0.5, 1)).toBe(0);
  });
});

describe('statusForBlockRate', () => {
  it('is good under 2%', () => {
    expect(statusForBlockRate(0.01)).toBe('good');
  });
  it('is warn between 2% and 5%', () => {
    expect(statusForBlockRate(0.02)).toBe('warn');
    expect(statusForBlockRate(0.05)).toBe('warn');
  });
  it('is bad above 5%', () => {
    expect(statusForBlockRate(0.051)).toBe('bad');
  });
});

describe('statusForLatency', () => {
  it('is none when latency is null (no data yet)', () => {
    expect(statusForLatency(null)).toBe('none');
  });
  it('is good under 500ms', () => {
    expect(statusForLatency(499)).toBe('good');
  });
  it('is warn between 500ms and 1500ms', () => {
    expect(statusForLatency(500)).toBe('warn');
    expect(statusForLatency(1500)).toBe('warn');
  });
  it('is bad above 1500ms', () => {
    expect(statusForLatency(1501)).toBe('bad');
  });
});

describe('formatAgoLabel', () => {
  it('returns an empty string before the first successful load', () => {
    expect(formatAgoLabel(0, Date.now())).toBe('');
  });
  it('says "updated just now" within the first 2 seconds', () => {
    const now = 1_000_000;
    expect(formatAgoLabel(now - 1000, now)).toBe('updated just now');
  });
  it('shows an exact second count after that', () => {
    const now = 1_000_000;
    expect(formatAgoLabel(now - 45_000, now)).toBe('updated 45s ago');
  });
});
