# Changelog

## [0.3.1](https://github.com/joaosantos99/figcraft-snapshot/compare/v0.3.0...v0.3.1) (2026-11-25)


### Bug Fixes

* keep a text-only element's opacity, positioning, paint order and clip ([a9f8b91](https://github.com/joaosantos99/figcraft-snapshot/commit/a9f8b91569813c7ced9b1683bd4b10c491b60c67))
* keep the whitespace of preformatted text ([ee1bb9b](https://github.com/joaosantos99/figcraft-snapshot/commit/ee1bb9bbd961165734639e0e0077b8354251d4b3))
* leave named grid lines out of the grid's tracks ([f93385a](https://github.com/joaosantos99/figcraft-snapshot/commit/f93385adf6fbdbc3ca6a3622efa189012123a3f3))
* let Esc cancel the picker while it picks inside an iframe ([ab09704](https://github.com/joaosantos99/figcraft-snapshot/commit/ab09704cbe4588f72e882ba6ec6af0a9ed18c84e))
* lift fixed elements out of their ancestors' clips to where they paint ([3fd64fe](https://github.com/joaosantos99/figcraft-snapshot/commit/3fd64fe588eb631a029bd6194ca84c778bedc2dd))
* map svg gradients through the bounding box after their gradientTransform ([bd75e4d](https://github.com/joaosantos99/figcraft-snapshot/commit/bd75e4d6fecf17451e4c0b12d9b0d0cf11d414c2))
* shift svg content by the viewBox origin ([e6f64f6](https://github.com/joaosantos99/figcraft-snapshot/commit/e6f64f6c5afdcf9de5837f3bfd136d99fbe3632d))
* time an iframe pick from the pick and end it when the frame fails first ([cc5be4d](https://github.com/joaosantos99/figcraft-snapshot/commit/cc5be4dc254fb5966e9301b0351cd6c3b12169e6))

## [0.3.0](https://github.com/joaosantos99/figcraft-snapshot/compare/v0.2.0...v0.3.0) (2026-11-25)


### Features

* capture list markers and positioned pseudo-element boxes ([89d87f3](https://github.com/joaosantos99/figcraft-snapshot/commit/89d87f33d0bdc473996a0410803fb8cfdb19bb6b))
* capture svgs as editable vector layers ([941f65e](https://github.com/joaosantos99/figcraft-snapshot/commit/941f65e9fb6fb5ede0dde062b7e01bfc199b22c5))
* give vector layers an editable vector network ([4246e94](https://github.com/joaosantos99/figcraft-snapshot/commit/4246e9415010091be9942fdefdde33baea332875))
* read svg shapes as subpaths of cubic segments ([7df16cf](https://github.com/joaosantos99/figcraft-snapshot/commit/7df16cfaa336f22d4328e49e0e24677f15d990c8))


### Bug Fixes

* bend svg arcs around their true centre and read flags joined to numbers ([e79a054](https://github.com/joaosantos99/figcraft-snapshot/commit/e79a054593485e91e93f7ab71ecd335fdedf30c2))
* clip content for every overflow but visible ([2120d99](https://github.com/joaosantos99/figcraft-snapshot/commit/2120d99aaf937aa0a1796255052ac68e319e8e37))
* drop text the page keeps invisible ([6ea24d7](https://github.com/joaosantos99/figcraft-snapshot/commit/6ea24d7fad0376008a68329324b42aff875eb714))
* keep children that reach past their frame's ends where the page put them ([00eedb7](https://github.com/joaosantos99/figcraft-snapshot/commit/00eedb7e6f1825352fed53a2b61c42af6c045d84))
* keep text from wrapping again in FigCraft's wider fonts ([d09e7a4](https://github.com/joaosantos99/figcraft-snapshot/commit/d09e7a4ecde4ba0c449e6aabf06e62155b6c0304))
* leave out elements a transform squashes to nothing ([cba6329](https://github.com/joaosantos99/figcraft-snapshot/commit/cba63297b563529f5f1c3775b0b6d4224d535435))
* leave out line breaks the page hides ([a10508a](https://github.com/joaosantos99/figcraft-snapshot/commit/a10508abbdc78fc23a07dde7e9f4657bd89183f4))
* measure auto layout padding before holding children ([09eb025](https://github.com/joaosantos99/figcraft-snapshot/commit/09eb0251bde64d6bf4991e0788df0465a4961d92))
* paint positioned layers in z-index order ([288fc29](https://github.com/joaosantos99/figcraft-snapshot/commit/288fc290914b725e33d0c9fcd399a72b62ed62f0))
* rasterize svgs whose path data can't be parsed ([3b05a42](https://github.com/joaosantos99/figcraft-snapshot/commit/3b05a423c6629f5ec9479261fa0c7980cd101376))
* resolve subgrid tracks, and drop placeholders the page doesn't show ([68ed8bc](https://github.com/joaosantos99/figcraft-snapshot/commit/68ed8bcb213487bb99826c949949934e25962118))

## [0.2.0](https://github.com/joaosantos99/figcraft-snapshot/compare/v0.1.0...v0.2.0) (2026-11-23)

### Features

- copy a whole iframe, scrolling it through like a whole page ([edf17c4](https://github.com/joaosantos99/figcraft-snapshot/commit/edf17c460d920b61afaa6dc7b0f45d407a706dc0))
- pick inside other sites' iframes, once allowed ([76206be](https://github.com/joaosantos99/figcraft-snapshot/commit/76206befc22598d5605d35cceffc4aace578bbe6))
- copy the pages inside iframes, from other sites once allowed ([0c23aeb](https://github.com/joaosantos99/figcraft-snapshot/commit/0c23aeb0cd173892c7eb2a27aa169f71eb1ee2fe))

### Bug Fixes

- stop the picker hanging on an iframe that never answers ([5f47173](https://github.com/joaosantos99/figcraft-snapshot/commit/5f4717318a42cf6c498ec066abec7f3b1931e4a9))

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
