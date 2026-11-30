.PHONY: serve build verify test

serve:
	bun course/server/server.ts

build:
	node course/tools/build.mjs

verify:
	node course/tools/verify.mjs

test:
	bun test course/server
