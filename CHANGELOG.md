# Changelog

## [0.4.0](https://github.com/joaosantos99/figcraft-snapshot/compare/v0.3.1...v0.4.0) (2026-11-29)


### Features

* add element picker overlay ([f547887](https://github.com/joaosantos99/figcraft-snapshot/commit/f54788717680ba204a0cd3320365215a2b4ffc4e))
* add fig file writer ([55d9365](https://github.com/joaosantos99/figcraft-snapshot/commit/55d9365bc7a8b048048457c6697ee1a328226188))
* add kiwi binary encoder ([a18fe59](https://github.com/joaosantos99/figcraft-snapshot/commit/a18fe593e5a12fc449691cfbbb5237350a95e3f6))
* add the firefox add-on id and declare no data collection ([82839a0](https://github.com/joaosantos99/figcraft-snapshot/commit/82839a0456b714b2c7f33cb8624211635670fd71))
* capture list markers and positioned pseudo-element boxes ([cd08087](https://github.com/joaosantos99/figcraft-snapshot/commit/cd08087f869c6a5f5ab3b4c7404506d21dda4b67))
* capture page elements as layers ([c34c5e5](https://github.com/joaosantos99/figcraft-snapshot/commit/c34c5e587761b838a521e2f801630308bba01165))
* capture svgs as editable vector layers ([156c158](https://github.com/joaosantos99/figcraft-snapshot/commit/156c15800c09161ae9c4a0f71748bf805e4b176e))
* copy a whole iframe, scrolling it through like a whole page ([3a2b9ef](https://github.com/joaosantos99/figcraft-snapshot/commit/3a2b9efae0ff42eacf122a6304fb502cdec663c6))
* copy the pages inside iframes, from other sites once allowed ([c5e2a0d](https://github.com/joaosantos99/figcraft-snapshot/commit/c5e2a0d9e107b9863836eb90e05a7a9926e16991))
* copy the picked element to the clipboard for figcraft ([1071a15](https://github.com/joaosantos99/figcraft-snapshot/commit/1071a15fce56e2c900780ce9f65a997a8787b821))
* copy the whole page by going up past the top element ([daf52e6](https://github.com/joaosantos99/figcraft-snapshot/commit/daf52e6d96a1c6b6a08ae701506366b39e692775))
* copy the whole page with cmd or ctrl enter after revealing scroll animations ([aa41a10](https://github.com/joaosantos99/figcraft-snapshot/commit/aa41a10a96a18ebca99cb98e723f00bc51172d0f))
* give vector layers an editable vector network ([fbb4369](https://github.com/joaosantos99/figcraft-snapshot/commit/fbb4369a5408a1fcec9fa7bf2c12f7002f48dde6))
* lay out block containers with auto layout by default ([82197d5](https://github.com/joaosantos99/figcraft-snapshot/commit/82197d58c4bbf4fa17c438b604046fd9c5e3898f))
* paste elements without a background on their nearest ancestor's colour ([5822de5](https://github.com/joaosantos99/figcraft-snapshot/commit/5822de589b17ea41ec6c3c9f12d38d42e99a9994))
* pick inside other sites' iframes, once allowed ([df3e425](https://github.com/joaosantos99/figcraft-snapshot/commit/df3e425f8748f90af7768b4958f4620eac8ee5a8))
* place background images by their css size, position and repeat ([e6bdad3](https://github.com/joaosantos99/figcraft-snapshot/commit/e6bdad396b39933ad590f85e983dbe2e0029bc09))
* read svg shapes as subpaths of cubic segments ([8c4b7e1](https://github.com/joaosantos99/figcraft-snapshot/commit/8c4b7e1ac9ec22b94b77d39e5c37b3a70a031383))
* turn captured layers into fig node changes ([bcf55e7](https://github.com/joaosantos99/figcraft-snapshot/commit/bcf55e79ee4011ea7435ddd11aaf2199664fa066))


### Bug Fixes

* bend svg arcs around their true centre and read flags joined to numbers ([a8921f5](https://github.com/joaosantos99/figcraft-snapshot/commit/a8921f5c9a5c1bd17b599aac483ebce61e6e60b9))
* capitalise words that start with accented letters, and only their first letter ([918cd26](https://github.com/joaosantos99/figcraft-snapshot/commit/918cd269f087d1717cf18ff29d9d8f67e854ce3b))
* capture videos, svg file styles and object-fit, and count blank canvases as left out ([e044a3c](https://github.com/joaosantos99/figcraft-snapshot/commit/e044a3cf161d24a60105ee729957126b0b9936ac))
* clip content for every overflow but visible ([40ee394](https://github.com/joaosantos99/figcraft-snapshot/commit/40ee394af2c846a10f4564d2e73b3b86ea95657c))
* count background images that can't be read as left out ([906048e](https://github.com/joaosantos99/figcraft-snapshot/commit/906048e05f033a024432e73668103714b1adf858))
* decode percent-encoded data uris and redraw images figcraft can't decode as png ([9a4c1d1](https://github.com/joaosantos99/figcraft-snapshot/commit/9a4c1d1121d2d1cd42e1709d3f12edcd3bd922b5))
* draw text, padding, gaps, radii and borders at the size css zoom and scale draw them ([351ec9a](https://github.com/joaosantos99/figcraft-snapshot/commit/351ec9a767df32ce41ae95750b363825dd2e9712))
* drop text the page keeps invisible ([4437ade](https://github.com/joaosantos99/figcraft-snapshot/commit/4437ade3e0f5fe1341fe5c29651cc9df1bbbcb7d))
* export blend modes, ring shadows, the page colour and empty wrappers' paint order ([cfc7423](https://github.com/joaosantos99/figcraft-snapshot/commit/cfc7423a4d0d5529b7fb51fa2c3840593f3179bc))
* give up on images that take over ten seconds to load ([8bdd8a5](https://github.com/joaosantos99/figcraft-snapshot/commit/8bdd8a5a70f01628d82706657f79b91cacf667d0))
* hash images without crypto.subtle so http pages keep their images ([0ee67f4](https://github.com/joaosantos99/figcraft-snapshot/commit/0ee67f456632069734064bfcaa1a7724b0c459e3))
* keep a text-only element's opacity, positioning, paint order and clip ([724aed9](https://github.com/joaosantos99/figcraft-snapshot/commit/724aed9202cfdae30ef3111db583443f392f9a97))
* keep children that reach past their frame's ends where the page put them ([02cb4e8](https://github.com/joaosantos99/figcraft-snapshot/commit/02cb4e89f3f26f43376be331f766c2eb1c76d63d))
* keep pure red colours instead of dropping them ([40019d5](https://github.com/joaosantos99/figcraft-snapshot/commit/40019d5c94e332e84eff420d2d1c8f85238a8fc0))
* keep single-side borders as single lines ([2f13715](https://github.com/joaosantos99/figcraft-snapshot/commit/2f137156f4c199af19b200926499bd5839aaf947))
* keep spacing, order and text sizes when pasting into figcraft ([61f3c32](https://github.com/joaosantos99/figcraft-snapshot/commit/61f3c323a99c55027537eb8d8c61449f07d7dbc3))
* keep text from wrapping again in FigCraft's wider fonts ([eff548c](https://github.com/joaosantos99/figcraft-snapshot/commit/eff548ce4ccec9e0a2c59ebfd3fd3fd4dcb98735))
* keep text split by line breaks when pasting ([4feb013](https://github.com/joaosantos99/figcraft-snapshot/commit/4feb013d37c42446cad6e0d46b9cb734fec63ed9))
* keep the whitespace of preformatted text ([6949bd5](https://github.com/joaosantos99/figcraft-snapshot/commit/6949bd5281e0de98670fb1ab73690be014cd7272))
* keep transparent gradient stops and place gradients by background size and position ([c8c19fd](https://github.com/joaosantos99/figcraft-snapshot/commit/c8c19fd445051f8d0f6ba94396a1d3ac6d5101a1))
* leave named grid lines out of the grid's tracks ([9c81492](https://github.com/joaosantos99/figcraft-snapshot/commit/9c81492ef158b0bc369ff0a19ceee47ac9a566a5))
* leave out elements a transform squashes to nothing ([87f3d90](https://github.com/joaosantos99/figcraft-snapshot/commit/87f3d9078fbd781048366e80f286c60948641555))
* leave out line breaks the page hides ([7024316](https://github.com/joaosantos99/figcraft-snapshot/commit/7024316df969cf50f14daad3a325b82c8e0fa937))
* let Esc cancel the picker while it picks inside an iframe ([f78baad](https://github.com/joaosantos99/figcraft-snapshot/commit/f78baadb758af1e12260fb338c25f208dc42b540))
* lift fixed elements out of their ancestors' clips to where they paint ([38d9585](https://github.com/joaosantos99/figcraft-snapshot/commit/38d9585a2546cce24559c19f270b920f62e6e364))
* map svg gradients through the bounding box after their gradientTransform ([1da53d4](https://github.com/joaosantos99/figcraft-snapshot/commit/1da53d40fc6a7ec7c9662947fdfb5b05b85e7080))
* measure auto layout padding before holding children ([e6ffbab](https://github.com/joaosantos99/figcraft-snapshot/commit/e6ffbabd09cbe42d4f3507809019ccdf8a5bed14))
* name the font the browser drew instead of css keywords ([2492131](https://github.com/joaosantos99/figcraft-snapshot/commit/24921318a3975d7db74b010bc745df45d9f17a8e))
* open a scriptable page in dev and log injection failures ([55e0e4a](https://github.com/joaosantos99/figcraft-snapshot/commit/55e0e4ae871a0ce4ddd67c14d8e568732f923b9b))
* paint background colours under background images, as css does ([1d59428](https://github.com/joaosantos99/figcraft-snapshot/commit/1d59428c6f30f8bcbbfccaeb434559cee324b8f8))
* paint every background layer, inline svg urls, mask-image icons and svg fonts and borders ([757b131](https://github.com/joaosantos99/figcraft-snapshot/commit/757b1316c1b5fd34fd7c2bbdfecf5ec2abd6670c))
* paint positioned layers in z-index order ([96eebd1](https://github.com/joaosantos99/figcraft-snapshot/commit/96eebd15486b0ce45b4f8dcf9bf30393ff144b6e))
* paste gradient text, text fill colours, hover-only underlines and input button labels ([ea27223](https://github.com/joaosantos99/figcraft-snapshot/commit/ea2722370b86923c27ed20a3697fea2334d3f274))
* paste inline text as one text layer with styled runs ([eca9094](https://github.com/joaosantos99/figcraft-snapshot/commit/eca9094f74499fb543c6a41d15177a8294b6e036))
* place gradients as css draws them on the box ([07d297e](https://github.com/joaosantos99/figcraft-snapshot/commit/07d297ea9dd6a7454b740a0dcc8c53f23dc420ec))
* place text as the page draws it after inline boxes, at run edges and in form fields ([33d62ff](https://github.com/joaosantos99/figcraft-snapshot/commit/33d62ffc6274694ae76b4ba51d78b0879c411fd8))
* rasterise inline svgs with their page styles and size ([c05271b](https://github.com/joaosantos99/figcraft-snapshot/commit/c05271b37b5ccea2a6b03bcc4ffccb98898694fa))
* rasterize svgs whose path data can't be parsed ([27cfeff](https://github.com/joaosantos99/figcraft-snapshot/commit/27cfeff78dc822b0f82d700740eb7bc7bd886a2c))
* resolve subgrid tracks, and drop placeholders the page doesn't show ([9a2e5ab](https://github.com/joaosantos99/figcraft-snapshot/commit/9a2e5abd642d0dbf772e3835b7ceb57fd39e818b))
* round corners whose radii overflow the box, like rounded-full pills ([53a6e55](https://github.com/joaosantos99/figcraft-snapshot/commit/53a6e554e1b2a222ed86a1d25144389a3743a0fc))
* shift svg content by the viewBox origin ([74ea59c](https://github.com/joaosantos99/figcraft-snapshot/commit/74ea59c2fee70dd2f3c2f53665901ddec359c174))
* stop the picker hanging on an iframe that never answers ([03bc67c](https://github.com/joaosantos99/figcraft-snapshot/commit/03bc67cfb43c704e8f5be0d251f3140bfb1f22f8))
* time an iframe pick from the pick and end it when the frame fails first ([8d0924c](https://github.com/joaosantos99/figcraft-snapshot/commit/8d0924cd3087433ea14c679539de531aa1aef1ea))
* warn when rotated or skewed elements paste straight ([a0e8311](https://github.com/joaosantos99/figcraft-snapshot/commit/a0e8311919c7862d18242d1957833ec9ae076a9e))
* warn when the capture cuts off deeply nested layers ([bb88fa4](https://github.com/joaosantos99/figcraft-snapshot/commit/bb88fa4d2242ef393ccfe50a308be0bd0c83c732))


### Performance Improvements

* measure text lines a word at a time instead of a character at a time ([e6dd25e](https://github.com/joaosantos99/figcraft-snapshot/commit/e6dd25e58931c8f3a684868fcfd432e225f47668))

## [0.3.1](https://github.com/joaosantos99/figcraft-snapshot/compare/v0.3.0...v0.3.1) (2026-11-25)


### Bug Fixes

* keep a text-only element's opacity, positioning, paint order and clip ([724aed9](https://github.com/joaosantos99/figcraft-snapshot/commit/724aed9202cfdae30ef3111db583443f392f9a97))
* keep the whitespace of preformatted text ([6949bd5](https://github.com/joaosantos99/figcraft-snapshot/commit/6949bd5281e0de98670fb1ab73690be014cd7272))
* leave named grid lines out of the grid's tracks ([9c81492](https://github.com/joaosantos99/figcraft-snapshot/commit/9c81492ef158b0bc369ff0a19ceee47ac9a566a5))
* let Esc cancel the picker while it picks inside an iframe ([f78baad](https://github.com/joaosantos99/figcraft-snapshot/commit/f78baadb758af1e12260fb338c25f208dc42b540))
* lift fixed elements out of their ancestors' clips to where they paint ([38d9585](https://github.com/joaosantos99/figcraft-snapshot/commit/38d9585a2546cce24559c19f270b920f62e6e364))
* map svg gradients through the bounding box after their gradientTransform ([1da53d4](https://github.com/joaosantos99/figcraft-snapshot/commit/1da53d40fc6a7ec7c9662947fdfb5b05b85e7080))
* shift svg content by the viewBox origin ([74ea59c](https://github.com/joaosantos99/figcraft-snapshot/commit/74ea59c2fee70dd2f3c2f53665901ddec359c174))
* time an iframe pick from the pick and end it when the frame fails first ([8d0924c](https://github.com/joaosantos99/figcraft-snapshot/commit/8d0924cd3087433ea14c679539de531aa1aef1ea))

## [0.3.0](https://github.com/joaosantos99/figcraft-snapshot/compare/v0.2.0...v0.3.0) (2026-11-25)


### Features

* capture list markers and positioned pseudo-element boxes ([cd08087](https://github.com/joaosantos99/figcraft-snapshot/commit/cd08087f869c6a5f5ab3b4c7404506d21dda4b67))
* capture svgs as editable vector layers ([156c158](https://github.com/joaosantos99/figcraft-snapshot/commit/156c15800c09161ae9c4a0f71748bf805e4b176e))
* give vector layers an editable vector network ([fbb4369](https://github.com/joaosantos99/figcraft-snapshot/commit/fbb4369a5408a1fcec9fa7bf2c12f7002f48dde6))
* read svg shapes as subpaths of cubic segments ([8c4b7e1](https://github.com/joaosantos99/figcraft-snapshot/commit/8c4b7e1ac9ec22b94b77d39e5c37b3a70a031383))


### Bug Fixes

* bend svg arcs around their true centre and read flags joined to numbers ([a8921f5](https://github.com/joaosantos99/figcraft-snapshot/commit/a8921f5c9a5c1bd17b599aac483ebce61e6e60b9))
* clip content for every overflow but visible ([40ee394](https://github.com/joaosantos99/figcraft-snapshot/commit/40ee394af2c846a10f4564d2e73b3b86ea95657c))
* drop text the page keeps invisible ([4437ade](https://github.com/joaosantos99/figcraft-snapshot/commit/4437ade3e0f5fe1341fe5c29651cc9df1bbbcb7d))
* keep children that reach past their frame's ends where the page put them ([02cb4e8](https://github.com/joaosantos99/figcraft-snapshot/commit/02cb4e89f3f26f43376be331f766c2eb1c76d63d))
* keep text from wrapping again in FigCraft's wider fonts ([eff548c](https://github.com/joaosantos99/figcraft-snapshot/commit/eff548ce4ccec9e0a2c59ebfd3fd3fd4dcb98735))
* leave out elements a transform squashes to nothing ([87f3d90](https://github.com/joaosantos99/figcraft-snapshot/commit/87f3d9078fbd781048366e80f286c60948641555))
* leave out line breaks the page hides ([7024316](https://github.com/joaosantos99/figcraft-snapshot/commit/7024316df969cf50f14daad3a325b82c8e0fa937))
* measure auto layout padding before holding children ([e6ffbab](https://github.com/joaosantos99/figcraft-snapshot/commit/e6ffbabd09cbe42d4f3507809019ccdf8a5bed14))
* paint positioned layers in z-index order ([96eebd1](https://github.com/joaosantos99/figcraft-snapshot/commit/96eebd15486b0ce45b4f8dcf9bf30393ff144b6e))
* rasterize svgs whose path data can't be parsed ([27cfeff](https://github.com/joaosantos99/figcraft-snapshot/commit/27cfeff78dc822b0f82d700740eb7bc7bd886a2c))
* resolve subgrid tracks, and drop placeholders the page doesn't show ([9a2e5ab](https://github.com/joaosantos99/figcraft-snapshot/commit/9a2e5abd642d0dbf772e3835b7ceb57fd39e818b))

## [0.2.0](https://github.com/joaosantos99/figcraft-snapshot/compare/v0.1.0...v0.2.0) (2026-11-23)

### Features

- copy a whole iframe, scrolling it through like a whole page ([3a2b9ef](https://github.com/joaosantos99/figcraft-snapshot/commit/3a2b9efae0ff42eacf122a6304fb502cdec663c6))
- pick inside other sites' iframes, once allowed ([df3e425](https://github.com/joaosantos99/figcraft-snapshot/commit/df3e425f8748f90af7768b4958f4620eac8ee5a8))
- copy the pages inside iframes, from other sites once allowed ([c5e2a0d](https://github.com/joaosantos99/figcraft-snapshot/commit/c5e2a0d9e107b9863836eb90e05a7a9926e16991))

### Bug Fixes

- stop the picker hanging on an iframe that never answers ([03bc67c](https://github.com/joaosantos99/figcraft-snapshot/commit/03bc67cfb43c704e8f5be0d251f3140bfb1f22f8))

## 0.1.0 (2026-11-20)

### Features

- place background images by their css size, position and repeat ([e6bdad3](https://github.com/joaosantos99/figcraft-snapshot/commit/e6bdad396b39933ad590f85e983dbe2e0029bc09))
- copy the whole page with cmd or ctrl enter after revealing scroll animations ([aa41a10](https://github.com/joaosantos99/figcraft-snapshot/commit/aa41a10a96a18ebca99cb98e723f00bc51172d0f))
- paste elements without a background on their nearest ancestor's colour ([5822de5](https://github.com/joaosantos99/figcraft-snapshot/commit/5822de589b17ea41ec6c3c9f12d38d42e99a9994))
- copy the whole page by going up past the top element ([daf52e6](https://github.com/joaosantos99/figcraft-snapshot/commit/daf52e6d96a1c6b6a08ae701506366b39e692775))
- lay out block containers with auto layout by default ([82197d5](https://github.com/joaosantos99/figcraft-snapshot/commit/82197d58c4bbf4fa17c438b604046fd9c5e3898f))
- copy the picked element to the clipboard for figcraft ([1071a15](https://github.com/joaosantos99/figcraft-snapshot/commit/1071a15fce56e2c900780ce9f65a997a8787b821))
- turn captured layers into fig node changes ([bcf55e7](https://github.com/joaosantos99/figcraft-snapshot/commit/bcf55e79ee4011ea7435ddd11aaf2199664fa066))
- capture page elements as layers ([c34c5e5](https://github.com/joaosantos99/figcraft-snapshot/commit/c34c5e587761b838a521e2f801630308bba01165))
- add fig file writer ([55d9365](https://github.com/joaosantos99/figcraft-snapshot/commit/55d9365bc7a8b048048457c6697ee1a328226188))
- add kiwi binary encoder ([a18fe59](https://github.com/joaosantos99/figcraft-snapshot/commit/a18fe593e5a12fc449691cfbbb5237350a95e3f6))
- add element picker overlay ([f547887](https://github.com/joaosantos99/figcraft-snapshot/commit/f54788717680ba204a0cd3320365215a2b4ffc4e))

### Bug Fixes

- hash images without crypto.subtle so http pages keep their images ([0ee67f4](https://github.com/joaosantos99/figcraft-snapshot/commit/0ee67f456632069734064bfcaa1a7724b0c459e3))
- paint background colours under background images, as css does ([1d59428](https://github.com/joaosantos99/figcraft-snapshot/commit/1d59428c6f30f8bcbbfccaeb434559cee324b8f8))
- decode percent-encoded data uris and redraw images figcraft can't decode as png ([9a4c1d1](https://github.com/joaosantos99/figcraft-snapshot/commit/9a4c1d1121d2d1cd42e1709d3f12edcd3bd922b5))
- warn when the capture cuts off deeply nested layers ([bb88fa4](https://github.com/joaosantos99/figcraft-snapshot/commit/bb88fa4d2242ef393ccfe50a308be0bd0c83c732))
- warn when rotated or skewed elements paste straight ([a0e8311](https://github.com/joaosantos99/figcraft-snapshot/commit/a0e8311919c7862d18242d1957833ec9ae076a9e))
- count background images that can't be read as left out ([906048e](https://github.com/joaosantos99/figcraft-snapshot/commit/906048e05f033a024432e73668103714b1adf858))
- give up on images that take over ten seconds to load ([8bdd8a5](https://github.com/joaosantos99/figcraft-snapshot/commit/8bdd8a5a70f01628d82706657f79b91cacf667d0))
- capitalise words that start with accented letters, and only their first letter ([918cd26](https://github.com/joaosantos99/figcraft-snapshot/commit/918cd269f087d1717cf18ff29d9d8f67e854ce3b))
- keep pure red colours instead of dropping them ([40019d5](https://github.com/joaosantos99/figcraft-snapshot/commit/40019d5c94e332e84eff420d2d1c8f85238a8fc0))
- keep single-side borders as single lines ([2f13715](https://github.com/joaosantos99/figcraft-snapshot/commit/2f137156f4c199af19b200926499bd5839aaf947))
- rasterise inline svgs with their page styles and size ([c05271b](https://github.com/joaosantos99/figcraft-snapshot/commit/c05271b37b5ccea2a6b03bcc4ffccb98898694fa))
- place gradients as css draws them on the box ([07d297e](https://github.com/joaosantos99/figcraft-snapshot/commit/07d297ea9dd6a7454b740a0dcc8c53f23dc420ec))
- name the font the browser drew instead of css keywords ([2492131](https://github.com/joaosantos99/figcraft-snapshot/commit/24921318a3975d7db74b010bc745df45d9f17a8e))
- paste inline text as one text layer with styled runs ([eca9094](https://github.com/joaosantos99/figcraft-snapshot/commit/eca9094f74499fb543c6a41d15177a8294b6e036))
- keep spacing, order and text sizes when pasting into figcraft ([61f3c32](https://github.com/joaosantos99/figcraft-snapshot/commit/61f3c323a99c55027537eb8d8c61449f07d7dbc3))
- keep text split by line breaks when pasting ([4feb013](https://github.com/joaosantos99/figcraft-snapshot/commit/4feb013d37c42446cad6e0d46b9cb734fec63ed9))
- open a scriptable page in dev and log injection failures ([55e0e4a](https://github.com/joaosantos99/figcraft-snapshot/commit/55e0e4ae871a0ce4ddd67c14d8e568732f923b9b))

### Performance Improvements

- measure text lines a word at a time instead of a character at a time ([e6dd25e](https://github.com/joaosantos99/figcraft-snapshot/commit/e6dd25e58931c8f3a684868fcfd432e225f47668))
