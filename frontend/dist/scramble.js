export class TextScramble {
    el;
    chars = '!-_\\/[]{}—=+*^?#';
    queue = [];
    rafId = 0;
    startTime = 0;
    resolve;
    constructor(el) {
        this.el = el;
        this.update = this.update.bind(this);
    }
    setText(newText) {
        const oldText = this.el.textContent ?? '';
        const length = Math.max(oldText.length, newText.length);
        this.resolve?.();
        cancelAnimationFrame(this.rafId);
        const promise = new Promise((res) => {
            this.resolve = res;
        });
        this.queue = [];
        for (let i = 0; i < length; i++) {
            const from = oldText.charAt(i);
            const to = newText.charAt(i);
            const start = Math.random() * 0.28;
            const end = start + 0.18 + Math.random() * 0.32;
            this.queue.push({ from, to, start, end, char: '' });
        }
        this.startTime = performance.now();
        this.update();
        return promise;
    }
    update() {
        const elapsed = (performance.now() - this.startTime) / 1000;
        const fragment = document.createDocumentFragment();
        let complete = 0;
        for (const item of this.queue) {
            if (elapsed >= item.end) {
                complete++;
                fragment.appendChild(document.createTextNode(item.to));
            }
            else if (elapsed >= item.start) {
                if (!item.char || Math.random() < 0.25) {
                    item.char = this.randomChar();
                }
                const span = document.createElement('span');
                span.className = 'd-glitch';
                span.textContent = item.char;
                fragment.appendChild(span);
            }
            else {
                fragment.appendChild(document.createTextNode(item.from));
            }
        }
        this.el.replaceChildren(fragment);
        if (complete === this.queue.length) {
            this.resolve?.();
            this.resolve = undefined;
        }
        else {
            this.rafId = requestAnimationFrame(this.update);
        }
    }
    randomChar() {
        const idx = Math.floor(Math.random() * this.chars.length);
        return this.chars.charAt(idx);
    }
}
//# sourceMappingURL=scramble.js.map