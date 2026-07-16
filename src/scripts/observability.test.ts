import { describe, it, expect } from 'vitest';
import { buildTrendChart, CHART_WIDTH, CHART_HEIGHT, CHART_PAD_TOP } from './observability';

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
