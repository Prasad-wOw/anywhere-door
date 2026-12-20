// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { cleanBookTitle, detectBookFormat, parseEpubBuffer } from './bookParsers';
import { buildSampleEpubBuffers } from './sampleLibrary';
import { applyBionicTransformToHtml } from './quoteCard';

describe('Reading Room EPUB & PDF utilities', () => {
  it('detects pdf and epub formats and cleans filenames', () => {
    expect(detectBookFormat('Meditations.EPUB')).toBe('epub');
    expect(detectBookFormat('paper_v2.pdf')).toBe('pdf');
    expect(detectBookFormat('notes.txt')).toBeNull();
    expect(cleanBookTitle('Deep_Work-Cal_Newport.epub')).toBe('Deep Work Cal Newport');
  });

  it('builds and parses valid sample EPUB archives with covers, chapters, and TOC', async () => {
    const samples = await buildSampleEpubBuffers();
    expect(samples.length).toBeGreaterThanOrEqual(2);

    const parsed = await parseEpubBuffer(samples[0].buffer, samples[0].fileName, {
      resolveImages: true,
    });
    expect(parsed.title).toContain('Meditations');
    expect(parsed.author).toBe('Marcus Aurelius');
    expect(parsed.coverDataUrl).toMatch(/^data:image\/svg\+xml/);
    expect(parsed.chapters.length).toBe(3);
    expect(parsed.toc.length).toBe(3);
    expect(parsed.totalWords).toBeGreaterThan(100);
  });

  it('applies Bionic Reading emphasis without corrupting tags', () => {
    const html = '<p>Perception precedes intention.</p>';
    const transformed = applyBionicTransformToHtml(html);
    expect(transformed).toContain('<b class="rr-bionic-head">Perce</b>ption');
  });
});
