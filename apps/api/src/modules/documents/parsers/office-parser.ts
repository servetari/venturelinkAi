import type { IDocumentParser, ParsedDocument } from './types.js';

const PPTX = 'application/vnd.openxmlformats-officedocument.presentationml.presentation';
const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

export class PptxParser implements IDocumentParser {
  readonly name = 'pptx';
  supports(mime: string): boolean {
    return mime === PPTX;
  }
  async parse(buffer: Buffer): Promise<ParsedDocument> {
    const officeparser = await import('officeparser');
    const text = (await officeparser.parseOfficeAsync(buffer)) as string;
    return { text, pages: [{ page: 1, text }] };
  }
}

export class XlsxParser implements IDocumentParser {
  readonly name = 'xlsx';
  supports(mime: string): boolean {
    return mime === XLSX;
  }
  async parse(buffer: Buffer): Promise<ParsedDocument> {
    const officeparser = await import('officeparser');
    const text = (await officeparser.parseOfficeAsync(buffer)) as string;
    return { text, pages: [{ page: 1, text }] };
  }
}
