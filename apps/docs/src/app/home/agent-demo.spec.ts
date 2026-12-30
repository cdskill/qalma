import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { AgentDemo } from './agent-demo';
import { createEmailDemo } from './agent-script';
import { HomeMotion } from './home-motion';

describe('Writing assistant demo', () => {
  it('changes only the intended paragraphs and keeps the sign-off through every edit', () => {
    const demo = createEmailDemo();
    const snapshots = [demo.html()];
    try {
      expect(demo.html()).not.toContain('I loved');
      for (const count of [1, 2, 3]) {
        expect(demo.applyThrough(count)).toBe(true);
        snapshots.push(demo.html());
      }
      expect(demo.applyThrough(0)).toBe(true);
      expect(demo.html()).toBe(snapshots[0]);
      expect(demo.applyThrough(3)).toBe(true);
      expect(demo.html()).toBe(snapshots[3]);
    } finally {
      demo.destroy();
    }
    const [original, rewritten, schedule, linked] = snapshots;
    expect(original).toContain('Just reaching out');
    expect(rewritten).toContain('I loved your sketches');
    expect(rewritten).not.toContain('Just reaching out');
    expect(rewritten).toContain('by March 4');
    expect(rewritten).not.toContain('<table');
    expect(schedule).not.toContain('by March 4');
    expect(schedule).not.toContain('<a ');
    for (const html of snapshots) {
      expect(html.startsWith('<p>Hi Sam,</p>')).toBe(true);
      expect(html.endsWith('<p>Thanks, Maya</p>')).toBe(true);
    }
    const result = new DOMParser().parseFromString(linked, 'text/html');
    expect(result.querySelectorAll('tr')).toHaveLength(4);
    expect(result.querySelectorAll('th')).toHaveLength(2);
    expect(
      result.querySelector('tbody tr:last-child td:last-child')?.textContent,
    ).toBe('March 18');
    expect(result.querySelector('a')?.textContent).toBe('hoopoe engraving');
    expect(result.querySelector('a')?.getAttribute('href')).toBe(
      '/hoopoes.webp',
    );
    expect(result.querySelector('strong')?.textContent).toBe(
      'hoopoe engraving',
    );
  });
});

describe('Agent demo playback', () => {
  const enabled = signal(true);
  let onScreen: (visible: boolean) => void;

  beforeEach(() => {
    enabled.set(true);
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        constructor(
          callback: (entries: Partial<IntersectionObserverEntry>[]) => void,
        ) {
          onScreen = (visible: boolean) =>
            callback([
              {
                isIntersecting: visible,
                intersectionRect: new DOMRect(0, 0, 500, visible ? 400 : 0),
                boundingClientRect: new DOMRect(0, 0, 500, 400),
              },
            ]);
        }
        observe() {
          onScreen(true);
        }
        disconnect() {
          return;
        }
      },
    );
    TestBed.configureTestingModule({
      imports: [AgentDemo],
      providers: [{ provide: HomeMotion, useValue: { enabled } }],
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  async function mount() {
    const fixture = TestBed.createComponent(AgentDemo);
    await fixture.whenStable();
    const host = fixture.nativeElement as HTMLElement;
    const get = (selector: string) => host.querySelector<HTMLElement>(selector);
    const click = (selector: string) => {
      const button = get(selector);
      expect(button).toBeTruthy();
      button?.click();
      fixture.detectChanges();
    };
    const advance = () => {
      get('.progress .active')?.dispatchEvent(new Event('animationend'));
      fixture.detectChanges();
    };
    return { get, click, advance };
  }

  it('pauses offscreen and by choice, and restarts from the original without exposing an editor', async () => {
    const { get, click, advance } = await mount();
    expect(get('[contenteditable]')).toBeNull();
    expect(get('.letter')?.textContent).toContain('Just reaching');
    onScreen(false);
    advance();
    expect(get('.letter')?.textContent).toContain('Just reaching');
    onScreen(true);
    advance();
    expect(get('.letter .agent-change')?.textContent).toContain('I loved');
    click('[aria-label="Pause demo"]');
    advance();
    advance();
    expect(get('table')).toBeNull();
    click('[aria-label="Play demo"]');
    for (let i = 0; i < 5; i++) advance();
    expect(get('.letter a')?.getAttribute('target')).toBe('_blank');
    click('[aria-label="Replay demo"]');
    expect(get('table')).toBeNull();
    expect(get('[aria-label="Pause demo"]')).toBeTruthy();
  });

  it('shows the result without autoplay when motion is off and lets visitors inspect each edit', async () => {
    enabled.set(false);
    const { get, click } = await mount();
    expect(get('.letter a')).toBeTruthy();
    expect(get('[aria-label="Replay demo"]')).toBeTruthy();
    click('.compare button:first-child');
    expect(get('.letter')?.textContent).toContain('Just reaching');
    click('.step:nth-child(2)');
    expect(get('table')).toBeTruthy();
    expect(get('.letter a')).toBeNull();
    click('.compare button:last-child');
    expect(get('.letter a')).toBeTruthy();
  });
});
