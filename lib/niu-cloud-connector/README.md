# niu-cloud-connector (bundled)

`index.js` is an unmodified copy of [gablau/niu-cloud-connector](https://github.com/gablau/niu-cloud-connector)
**2.0.0** (commit `cc53aaa62bd1f1e06069ae5a8d169465acb647ec`), a fork of
[BlueAndi/niu-cloud-connector](https://github.com/BlueAndi/niu-cloud-connector). See [LICENSE](LICENSE).

It is bundled instead of being a git dependency because npm 12 refuses git dependencies
by default (`allow-git=none`). The library has no dependencies of its own.

To update it, copy `index.js` of the new release tag over this one, update the version and commit above
and check the [changelog](https://github.com/gablau/niu-cloud-connector/blob/master/CHANGELOG.md).
