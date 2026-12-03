PipVault Trade Certificate Default Background Presets
=====================================================

Upload the following 6 background image files into this directory
(`public/certificates/`) using these exact filenames:

1. silver-surfer.jpg         (Silver Surfer — default dimness: 25%, Y-offset: 50%)
2. holo-liquid.jpg           (Holo Liquid — default dimness: 58%, Y-offset: 50%)
3. liquid-chrome.jpg         (Liquid Chrome — default dimness: 55%, Y-offset: 50%)
4. world-is-yours.jpg        (World Is Yours — default dimness: 45%, Y-offset: 45%)
5. midnight-lambo.jpg        (Midnight Lambo — default dimness: 35%, Y-offset: 55%)
6. wolf-of-wall-street.png   (Wolf of Wall Street — default dimness: 48%, Y-offset: 35%)

Notes:
- These files are served directly from Vite's `public/` directory at runtime
  via `${import.meta.env.BASE_URL}certificates/<filename>`.
- Until a file is uploaded, PipVault gracefully falls back to a sleek dark
  matte preview card and renders Obsidian Aurora during 1600x900 PNG export.
