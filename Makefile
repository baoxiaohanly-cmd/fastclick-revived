SHELL := /bin/bash

build: build/fastclick.min.js

build/fastclick.min.js: lib/fastclick.js
	@mkdir -p build
	@echo "Building build/fastclick.min.js..."
	npx terser $< -o $@ --compress --mangle --comments '/@preserve|@license|MIT|copyright/i'
	@echo "✔ Done ($$(wc -c < $@ | tr -d ' ') bytes)"

test:
	npm test

clean:
	rm -rf build

.PHONY: build test clean
