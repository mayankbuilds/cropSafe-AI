import fs from 'node:fs';
import path from 'node:path';
import axe from 'axe-core';
import { JSDOM } from 'jsdom';
import { describe, expect, it } from 'vitest';

function loadHtml(filename: string): JSDOM {
  const html = fs.readFileSync(path.resolve(process.cwd(), 'public', filename), 'utf8');
  return new JSDOM(html, { pretendToBeVisual: true });
}

describe('Accessibility (axe-core WCAG 2.2 AA) & DOM contracts', () => {
  for (const page of ['index.html', 'app.html', '404.html']) {
    it(`${page} has zero axe-core accessibility violations and no inline styles`, async () => {
      const dom = loadHtml(page);
      expect(dom.window.document.querySelectorAll('[style]').length).toBe(0);
      const results = await axe.run(dom.window.document.documentElement);
      expect(results.violations).toEqual([]);
    });
  }

  it('exposes required interactive IDs for home.js and app.js', () => {
    const home = loadHtml('index.html').window.document;
    expect(home.getElementById('homeDistrict')).not.toBeNull();
    expect(home.getElementById('homeSprayWindows')).not.toBeNull();
    expect(home.getElementById('quickTriageForm')).not.toBeNull();
    expect(home.querySelector('a[href="/app?view=assistant"]')).not.toBeNull();
    expect(home.querySelector('footer.dark-footer')).not.toBeNull();
    expect(home.querySelector('aside.sidebar')).not.toBeNull();

    const app = loadHtml('app.html').window.document;
    expect(app.getElementById('districtSelect')).not.toBeNull();
    expect(app.getElementById('weatherBanner')).not.toBeNull();
    expect(app.getElementById('analyzeForm')).not.toBeNull();
    expect(app.getElementById('cardOutput')).not.toBeNull();
    expect(app.getElementById('navWorkspaceBtn')).not.toBeNull();
    expect(app.getElementById('navAssistantBtn')).not.toBeNull();
    expect(app.getElementById('workspaceView')).not.toBeNull();
    expect(app.getElementById('assistantView')).not.toBeNull();
    expect(app.getElementById('standaloneChatThread')).not.toBeNull();
    expect(app.getElementById('standaloneChatForm')).not.toBeNull();
    expect(app.getElementById('standaloneChatInput')).not.toBeNull();
    expect(app.querySelectorAll('[data-quick-chat]').length).toBeGreaterThanOrEqual(3);
    expect(app.querySelector('footer.dark-footer')).not.toBeNull();
  });
});
