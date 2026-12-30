# r2si-sool

An Estonian-language companion page for the geocaching puzzle [Räsimise ja soolamise](https://www.geopeitus.ee/aare/rasimise-ja-soolamise).

Open `index.html` in a browser. There is no build step and there are no dependencies.

- The page lists the author's 5000 coordinates, 1000 salts and SHA-256 hash.
- You pick one coordinate and one salt, and the page compares their hash with the author's. An automatic solver can also try every pair in every supported order and separator. It runs in local worker threads, then selects, highlights and checks the matching pair.
- The author does not publish how the salt is joined to the coordinate, so the order and the separator are settings.
- A counter at the top shows how many of the 40 million variants you and the solver have tried. The solver works in random order, so its count differs from run to run.
- Checked pairs are kept in the browser's local storage. The RESTART button clears them and starts the page afresh. There are no analytics.
- The page loads a map from OpenStreetMap once the map is scrolled into view, and OpenStreetMap then sees the visitor's IP address and the selected coordinate. It makes no other network requests.

The coordinates, salts and hash in `data.js` are the work of the puzzle's author.
