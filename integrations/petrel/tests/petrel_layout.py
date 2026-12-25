"""Synchronize viewport assertions with the workbench host's sidebar animation."""


def settle_layout(root):
    """Require the actual panel geometry to stabilize. Overflow is tested by each caller."""
    root.evaluate(
        """async el => {
            await document.fonts.ready;
            const start = performance.now();
            let last, since = start;
            for (;;) {
                const now = await new Promise(requestAnimationFrame);
                const {left, width} = el.getBoundingClientRect();
                const key = [left, width].join(',');
                if (key !== last) { last = key; since = now; }
                if (now - since >= 120) return;
                if (now - start > 4000) throw Error('Layout still moving');
            }
        }"""
    )
