# Club transformation scenes (6) - from the replacement video (64.96 s)
Each scene = one transformation (before -> after), to sit under the text about it. See manifest.json (Arabic title/description per scene).

Per scene (slug = e.g. 01-central-garden):
- <slug>-before.webp / -mid.webp / -after.webp : 1280x720 stills
- <slug>.mp4 (1280x720, muted, ~10 s) and <slug>-small.mp4 (640x360, for phones)
- frames/<slug>/f001.webp ... : 8 fps frame sequence (800x450) for SCROLL-CONTROLLED playback

Scroll control: scroll-scrub.js (no library). Scroll down = plays forward, scroll up = reverses.
  <div class="scrub" data-frames="media/tanta/transformations/frames/01-central-garden/" data-count="79" data-poster="media/tanta/transformations/01-central-garden-before.webp"></div>
  <script src="scroll-scrub.js" defer></script>
(data-count per scene is in manifest.json -> scenes[].frames.count). demo.html shows it working (tested in a real browser). Honours prefers-reduced-motion (shows the final "after" frame).
The end card of the video (59.3-65 s, the campaign poster) is NOT included.
