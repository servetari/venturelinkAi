export interface ParsedPage {
  page: number;
  text: string;
}

export interface ParsedDocument {
  text: string;
  pages: ParsedPage[];
}

/** GoF Strategy — one impl per supported mime type. */
export interface IDocumentParser {
  readonly name: string;
  supports(mime: string): boolean;
  parse(buffer: Buffer): Promise<ParsedDocument>;
}
