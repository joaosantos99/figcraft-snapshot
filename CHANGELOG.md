# Changelog

## [0.2.0](https://github.com/joaosantos99/figcraft-snapshot/compare/v0.1.0...v0.2.0) (2026-11-20)


### Features

* add element picker overlay ([f547887](https://github.com/joaosantos99/figcraft-snapshot/commit/f54788717680ba204a0cd3320365215a2b4ffc4e))
* add fig file writer ([55d9365](https://github.com/joaosantos99/figcraft-snapshot/commit/55d9365bc7a8b048048457c6697ee1a328226188))
* add kiwi binary encoder ([a18fe59](https://github.com/joaosantos99/figcraft-snapshot/commit/a18fe593e5a12fc449691cfbbb5237350a95e3f6))
* capture page elements as layers ([c34c5e5](https://github.com/joaosantos99/figcraft-snapshot/commit/c34c5e587761b838a521e2f801630308bba01165))
* copy the picked element to the clipboard for figcraft ([1071a15](https://github.com/joaosantos99/figcraft-snapshot/commit/1071a15fce56e2c900780ce9f65a997a8787b821))
* copy the whole page by going up past the top element ([68d3602](https://github.com/joaosantos99/figcraft-snapshot/commit/68d36025baa60cb8ece689c4f159a0b63987c629))
* copy the whole page with cmd or ctrl enter after revealing scroll animations ([67a88f7](https://github.com/joaosantos99/figcraft-snapshot/commit/67a88f7ec20205f254f6cb755926ecf8584f5f8f))
* lay out block containers with auto layout by default ([be11161](https://github.com/joaosantos99/figcraft-snapshot/commit/be11161ed86734c8bae30fc86f5354c079662d0d))
* paste elements without a background on their nearest ancestor's colour ([907cd76](https://github.com/joaosantos99/figcraft-snapshot/commit/907cd76409e40014ffe686338e735b8ca1442ed8))
* place background images by their css size, position and repeat ([af25b8d](https://github.com/joaosantos99/figcraft-snapshot/commit/af25b8d68f2db5fa03bc3b07422d78dbb30218cc))
* turn captured layers into fig node changes ([bcf55e7](https://github.com/joaosantos99/figcraft-snapshot/commit/bcf55e79ee4011ea7435ddd11aaf2199664fa066))


### Bug Fixes

* capitalise words that start with accented letters, and only their first letter ([9114adb](https://github.com/joaosantos99/figcraft-snapshot/commit/9114adb8ffca4daad311829f145b52857c03be57))
* count background images that can't be read as left out ([d4187fc](https://github.com/joaosantos99/figcraft-snapshot/commit/d4187fc84af50943aa384362afec5aca2dac2bce))
* decode percent-encoded data uris and redraw images figcraft can't decode as png ([5883900](https://github.com/joaosantos99/figcraft-snapshot/commit/588390059858d00f48a108756640ade0857dc2f6))
* give up on images that take over ten seconds to load ([762ff5b](https://github.com/joaosantos99/figcraft-snapshot/commit/762ff5b74430bf7941a252aa84dfcc47931d6738))
* hash images without crypto.subtle so http pages keep their images ([c769798](https://github.com/joaosantos99/figcraft-snapshot/commit/c7697982c2b1bc41984b1b6c33bed77d3801a73a))
* keep pure red colours instead of dropping them ([a31e7bf](https://github.com/joaosantos99/figcraft-snapshot/commit/a31e7bfc59f9f1d681dcc2a1d92462a2e394a124))
* keep single-side borders as single lines ([33c86f6](https://github.com/joaosantos99/figcraft-snapshot/commit/33c86f6d9ecb5bd2d35f84f6008bf1e8ecac3429))
* keep spacing, order and text sizes when pasting into figcraft ([617bd3e](https://github.com/joaosantos99/figcraft-snapshot/commit/617bd3e0b1e32c7888ed6c1ea57e5fa49ed95fcb))
* keep text split by line breaks when pasting ([eae8c0d](https://github.com/joaosantos99/figcraft-snapshot/commit/eae8c0d49ee044760587cc9e970f5a8b418c852a))
* name the font the browser drew instead of css keywords ([0466f7b](https://github.com/joaosantos99/figcraft-snapshot/commit/0466f7b6073ed745bc7133776391920aef2e374f))
* open a scriptable page in dev and log injection failures ([55e0e4a](https://github.com/joaosantos99/figcraft-snapshot/commit/55e0e4ae871a0ce4ddd67c14d8e568732f923b9b))
* paint background colours under background images, as css does ([4b723d6](https://github.com/joaosantos99/figcraft-snapshot/commit/4b723d6157f4b7061a959ac979c3a8462d5afdfa))
* paste inline text as one text layer with styled runs ([65b95fc](https://github.com/joaosantos99/figcraft-snapshot/commit/65b95fc0d8cdc8f0e6930c040d93d931c8919f12))
* place gradients as css draws them on the box ([4c7f550](https://github.com/joaosantos99/figcraft-snapshot/commit/4c7f550e30fec270fb65fce9ee0c43ac0b71a993))
* rasterise inline svgs with their page styles and size ([6caf61e](https://github.com/joaosantos99/figcraft-snapshot/commit/6caf61ea8606385dd952f8c7fed1596b8f88e8e5))
* warn when rotated or skewed elements paste straight ([8815622](https://github.com/joaosantos99/figcraft-snapshot/commit/8815622a7fea2b5622dbef23607854c7b57c9f14))
* warn when the capture cuts off deeply nested layers ([4486037](https://github.com/joaosantos99/figcraft-snapshot/commit/44860376f6be378088902d4063501feed6b49a24))


### Performance Improvements

* measure text lines a word at a time instead of a character at a time ([d819349](https://github.com/joaosantos99/figcraft-snapshot/commit/d8193493bd71bf208989e49a72ff84d3129eacc9))

## 0.1.0 (2026-11-20)

### Features

- place background images by their css size, position and repeat ([af25b8d](https://github.com/joaosantos99/figcraft-snapshot/commit/af25b8d68f2db5fa03bc3b07422d78dbb30218cc))
- copy the whole page with cmd or ctrl enter after revealing scroll animations ([67a88f7](https://github.com/joaosantos99/figcraft-snapshot/commit/67a88f7ec20205f254f6cb755926ecf8584f5f8f))
- paste elements without a background on their nearest ancestor's colour ([907cd76](https://github.com/joaosantos99/figcraft-snapshot/commit/907cd76409e40014ffe686338e735b8ca1442ed8))
- copy the whole page by going up past the top element ([68d3602](https://github.com/joaosantos99/figcraft-snapshot/commit/68d36025baa60cb8ece689c4f159a0b63987c629))
- lay out block containers with auto layout by default ([be11161](https://github.com/joaosantos99/figcraft-snapshot/commit/be11161ed86734c8bae30fc86f5354c079662d0d))
- copy the picked element to the clipboard for figcraft ([1071a15](https://github.com/joaosantos99/figcraft-snapshot/commit/1071a15fce56e2c900780ce9f65a997a8787b821))
- turn captured layers into fig node changes ([bcf55e7](https://github.com/joaosantos99/figcraft-snapshot/commit/bcf55e79ee4011ea7435ddd11aaf2199664fa066))
- capture page elements as layers ([c34c5e5](https://github.com/joaosantos99/figcraft-snapshot/commit/c34c5e587761b838a521e2f801630308bba01165))
- add fig file writer ([55d9365](https://github.com/joaosantos99/figcraft-snapshot/commit/55d9365bc7a8b048048457c6697ee1a328226188))
- add kiwi binary encoder ([a18fe59](https://github.com/joaosantos99/figcraft-snapshot/commit/a18fe593e5a12fc449691cfbbb5237350a95e3f6))
- add element picker overlay ([f547887](https://github.com/joaosantos99/figcraft-snapshot/commit/f54788717680ba204a0cd3320365215a2b4ffc4e))

### Bug Fixes

- hash images without crypto.subtle so http pages keep their images ([c769798](https://github.com/joaosantos99/figcraft-snapshot/commit/c7697982c2b1bc41984b1b6c33bed77d3801a73a))
- paint background colours under background images, as css does ([4b723d6](https://github.com/joaosantos99/figcraft-snapshot/commit/4b723d6157f4b7061a959ac979c3a8462d5afdfa))
- decode percent-encoded data uris and redraw images figcraft can't decode as png ([5883900](https://github.com/joaosantos99/figcraft-snapshot/commit/588390059858d00f48a108756640ade0857dc2f6))
- warn when the capture cuts off deeply nested layers ([4486037](https://github.com/joaosantos99/figcraft-snapshot/commit/44860376f6be378088902d4063501feed6b49a24))
- warn when rotated or skewed elements paste straight ([8815622](https://github.com/joaosantos99/figcraft-snapshot/commit/8815622a7fea2b5622dbef23607854c7b57c9f14))
- count background images that can't be read as left out ([d4187fc](https://github.com/joaosantos99/figcraft-snapshot/commit/d4187fc84af50943aa384362afec5aca2dac2bce))
- give up on images that take over ten seconds to load ([762ff5b](https://github.com/joaosantos99/figcraft-snapshot/commit/762ff5b74430bf7941a252aa84dfcc47931d6738))
- capitalise words that start with accented letters, and only their first letter ([9114adb](https://github.com/joaosantos99/figcraft-snapshot/commit/9114adb8ffca4daad311829f145b52857c03be57))
- keep pure red colours instead of dropping them ([a31e7bf](https://github.com/joaosantos99/figcraft-snapshot/commit/a31e7bfc59f9f1d681dcc2a1d92462a2e394a124))
- keep single-side borders as single lines ([33c86f6](https://github.com/joaosantos99/figcraft-snapshot/commit/33c86f6d9ecb5bd2d35f84f6008bf1e8ecac3429))
- rasterise inline svgs with their page styles and size ([6caf61e](https://github.com/joaosantos99/figcraft-snapshot/commit/6caf61ea8606385dd952f8c7fed1596b8f88e8e5))
- place gradients as css draws them on the box ([4c7f550](https://github.com/joaosantos99/figcraft-snapshot/commit/4c7f550e30fec270fb65fce9ee0c43ac0b71a993))
- name the font the browser drew instead of css keywords ([0466f7b](https://github.com/joaosantos99/figcraft-snapshot/commit/0466f7b6073ed745bc7133776391920aef2e374f))
- paste inline text as one text layer with styled runs ([65b95fc](https://github.com/joaosantos99/figcraft-snapshot/commit/65b95fc0d8cdc8f0e6930c040d93d931c8919f12))
- keep spacing, order and text sizes when pasting into figcraft ([617bd3e](https://github.com/joaosantos99/figcraft-snapshot/commit/617bd3e0b1e32c7888ed6c1ea57e5fa49ed95fcb))
- keep text split by line breaks when pasting ([eae8c0d](https://github.com/joaosantos99/figcraft-snapshot/commit/eae8c0d49ee044760587cc9e970f5a8b418c852a))
- open a scriptable page in dev and log injection failures ([55e0e4a](https://github.com/joaosantos99/figcraft-snapshot/commit/55e0e4ae871a0ce4ddd67c14d8e568732f923b9b))

### Performance Improvements

- measure text lines a word at a time instead of a character at a time ([d819349](https://github.com/joaosantos99/figcraft-snapshot/commit/d8193493bd71bf208989e49a72ff84d3129eacc9))
