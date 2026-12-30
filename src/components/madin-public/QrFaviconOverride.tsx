'use client';

import { useEffect } from 'react';

const QR_ICON_SELECTOR =
  'link[rel="icon"], link[rel="shortcut icon"], link[rel="apple-touch-icon"], link[rel="apple-touch-icon-precomposed"]';

export default function QrFaviconOverride() {
  useEffect(() => {
    const head = document.head;
    if (!head) return;

    const existing = Array.from(head.querySelectorAll(QR_ICON_SELECTOR)) as HTMLLinkElement[];
    const removedNodes: { node: HTMLLinkElement; nextSibling: ChildNode | null }[] = [];

    for (const link of existing) {
      const href = link.getAttribute('href') || '';
      if (!href.includes('/qr-favicon')) {
        removedNodes.push({ node: link, nextSibling: link.nextSibling });
        link.remove();
      }
    }

    const injected: HTMLLinkElement[] = [];
    const specs: { rel: string; href: string; type?: string; sizes?: string }[] = [
      { rel: 'icon', href: '/qr-favicon.png', type: 'image/png', sizes: '64x64' },
      { rel: 'icon', href: '/qr-favicon-192.png', type: 'image/png', sizes: '192x192' },
      { rel: 'shortcut icon', href: '/qr-favicon.png', type: 'image/png' },
      { rel: 'apple-touch-icon', href: '/qr-favicon-192.png' },
    ];

    for (const spec of specs) {
      const alreadyPresent = head.querySelector(
        `link[rel="${spec.rel}"][href="${spec.href}"]`
      );
      if (alreadyPresent) continue;
      const el = document.createElement('link');
      el.rel = spec.rel;
      el.href = spec.href;
      if (spec.type) el.type = spec.type;
      if (spec.sizes) el.setAttribute('sizes', spec.sizes);
      head.appendChild(el);
      injected.push(el);
    }

    return () => {
      for (const el of injected) el.remove();
      for (const item of removedNodes.reverse()) {
        if (!item.node.isConnected) {
          head.insertBefore(item.node, item.nextSibling);
        }
      }
    };
  }, []);

  return null;
}
