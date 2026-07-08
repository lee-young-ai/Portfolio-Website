export type Confidence = 'high' | 'medium' | 'low';

export interface LineItem {
  description: string;
  quantity: number;
  unitPrice: number;
  total: number;
}

export interface ExtractionConfidence {
  vendor: Confidence;
  documentNumber: Confidence;
  date: Confidence;
  lineItems: Confidence;
  subtotal: Confidence;
  tax: Confidence;
  grandTotal: Confidence;
}

export interface ExtractionResult {
  vendor: string;
  documentNumber: string;
  date: string;
  lineItems: LineItem[];
  subtotal: number;
  tax: number;
  grandTotal: number;
  confidence: ExtractionConfidence;
}

export interface ValidationCheck {
  id: string;
  label: string;
  passed: boolean;
}

export interface ValidatedExtraction {
  result: ExtractionResult;
  checks: ValidationCheck[];
  avgConfidenceScore: number;
  allPassed: boolean;
}
