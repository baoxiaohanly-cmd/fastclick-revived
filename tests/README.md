# Tests

## Automated (Node.js)

```sh
npm install
npm test
```

The suite under `tests/node/` runs on the built-in `node --test` runner with
jsdom. It simulates iOS / Android / BlackBerry / desktop user agents and
drives synthetic touch events through the library. It covers the fixes listed
in CHANGELOG.md (upstream issues #358, #549, #548, #450, #514, #371, #150,
#71, #227, #36, #268, #251, plus preserved behaviours #159, #111, #23, #18,
#15, #36-phantom).

Requires Node.js ≥ 18 (for `node --test`).

## Manual (browser)

The `tests/*.html` files inherited from the original project are manual
regression fixtures: open them on a touch device (or via devtools touch
emulation) and verify the behaviour described in the file name / comments.