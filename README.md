# Cloud PC Keyboard Release

In Chrome open `chrome://extensions`, enable Developer mode, select **Load unpacked** and choose `extension/`. Use a permanent folder. Open a fresh Windows App session with Keyboard shortcuts enabled and enter full screen using the session toolbar.

Press and release left Ctrl and left Alt together, without another key. When the local keyboard notice appears, use Alt+Tab or Super. Switch back to the full-screen Chrome window to restore capture automatically. If you stayed in Chrome, click the overlay to resume. That click is not sent to the remote desktop. If capture fails, click to retry. No Escape is generated. The client still sees balanced Ctrl and Alt presses and releases so ordinary remote shortcuts retain trusted key events. Avoid using the gesture where bare modifiers have a special meaning.

The script runs only on the Microsoft hosts listed in the manifest. It observes top-level Keyboard Lock requests, does not store or transmit input, and leaves windowed sessions alone. A different session origin, focused nested frame or client that doesn't use this API may not work. Browser and desktop shortcut handling depends on the host. Test in a noncritical session before relying on it.

Test with Node 22, `npm ci`, `npx playwright install chromium --no-shell`, then `xvfb-run -a npm test`. The test intercepts the browser fixture locally, without connecting to Microsoft. No compilation is required.
