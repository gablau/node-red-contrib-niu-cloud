# Changelog
All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](http://keepachangelog.com/en/1.0.0/)
and this project adheres to [Semantic Versioning](http://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [2.0.0] - 2026-12-07

### Breaking changes
- Minimum Node version is 22.0.0 (required by `niu-cloud-connector` 2.0.0)
- Errors are reported with the input message (`done(error)`), so they can be handled with a Catch node; the error is a text (`NIU cloud <action>: <message>`) instead of the connector error object
- Error messages of the connector changed, e.g. "Bad request." is now "Bad request (HTTP xxx)." and login, JSON and NIU cloud errors are no longer reported as "Fetch error."

### Added
- New actions: Vehicle detail, Motor info (v5), Battery info (v5), Ride statistics, Cycling statistics (day / week / month, `msg.period`), Tire pressure, Power status, Battery history, Vehicle condition, Unread messages, Track image, Smart service status
- Help text for the nodes

### Changed
- Updated `niu-cloud-connector` to 2.0.0 (NIU app 5.12.2 requests, request timeout, v5 API for Overall Tally); see its [changelog](https://github.com/gablau/niu-cloud-connector/blob/master/CHANGELOG.md)
- `niu-cloud-connector` is bundled in `lib/niu-cloud-connector` instead of being a git dependency: npm 12 refuses git dependencies by default, so the installation failed
- The node label shows the name, if set, otherwise the action
- Vehicle position marked as deprecated (no longer used by the NIU app), use Motor info (v5)

### Fixed
- Name of the niu-cloud node was not saved
- Status listeners of the niu-cloud node were not removed on redeploy (memory leak)
- Token errors were not detected when "TOKEN ERROR" was at the start of the message or in lower case

### Security
- The session token is no longer written to the Node-RED log, debug sidebar or console with errors and debug logs
- Debug logs no longer overwrite the session token of the shared connector client
- Debug Cloud help warns that the NIU Cloud responses contain personal data
- Updated dev dependencies (eslint, cross-spawn, brace-expansion, minimatch, source-map-js) to fix known vulnerabilities

## [1.2.1] - 2026-09-11

### Changed
- Updated dependencies
- Migrated linting to ESLint 10 flat config (`eslint.config.mjs`); `eslint-config-airbnb-base` replaced by `@eslint/js`, `eslint-plugin-json` by `@eslint/json`, `eslint-plugin-html` by `@html-eslint`
- Removed `eslint-plugin-import`, `eslint-plugin-progress` and the legacy `.eslintrc.json` / `.eslintignore`
- Update Copyright

## [1.2.0] - 2025-04-10

### Changed
- Update `niu-cloud-connector` dependancy
- Update Copyright

## [1.1.0] - 2024-01-27

### Added
- Option to debug communication with niu cloud

### Changed
- Update `niu-cloud-connector` dependancy
- Increased minimum Node version to 18.0.0
- Increased minimum Node-RED version to 3.0.0
- Update Copyright

## [1.0.2] - 2023-02-07

### Changed
- Missing repo links

## [1.0.1] - 2023-02-07

### Changed
- Updated dependencies for security reasons
- Provided examples
- Compatibility with Scorecard

## 1.0.0 - 2021-09-09

### Added
- Credential management and access token recovery from the NIU Cloud 
- Management of debug logs 
- NIU Cloud actions: 
    - **Vehicles** Get a list of vehicles.
    - **Motor info** Get motor info of vehicle.
    - **Overall Tally** Get overall tally of vehicle.
    - **Battery info** Get battery info of vehicle.
    - **Battery health** Get battery health of vehicle.
    - **FW Version** Get firmware version.
    - **Vehicle position** Get current position of a vehicle.
    - **Update info** Get update information.
    - **Tracks** Get recorded tracks.


[Unreleased]: https://github.com/gablau/node-red-contrib-niu-cloud/compare/1.2.1...HEAD
[1.2.1]: https://github.com/gablau/node-red-contrib-niu-cloud/compare/1.2.0...1.2.1
[1.2.0]: https://github.com/gablau/node-red-contrib-niu-cloud/compare/1.1.0...1.2.0
[1.1.0]: https://github.com/gablau/node-red-contrib-blynk-ws/compare/1.0.2...1.1.0
[1.0.2]: https://github.com/gablau/node-red-contrib-blynk-ws/compare/1.0.1...1.0.2
[1.0.1]: https://github.com/gablau/node-red-contrib-blynk-ws/compare/1.0.0...1.0.1

