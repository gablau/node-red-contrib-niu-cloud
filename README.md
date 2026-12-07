# node-red-contrib-niu-cloud
![Information Panel](./docs/img/node-red-niu-cloud.png)

A [Node-RED](https://nodered.org/) library for connect to NIU Cloud for your electric scooter

[![npm version](https://img.shields.io/npm/v/node-red-contrib-niu-cloud.svg)](https://www.npmjs.com/package/node-red-contrib-niu-cloud)
[![Npm download](https://img.shields.io/npm/dm/node-red-contrib-niu-cloud.svg)](https://www.npmjs.com/package/node-red-contrib-niu-cloud)
[![GitHub stars](https://img.shields.io/github/stars/gablau/node-red-contrib-niu-cloud.svg)](https://github.com/gablau/node-red-contrib-niu-cloud/stargazers)
[![GitHub issues](https://img.shields.io/github/issues/gablau/node-red-contrib-niu-cloud.svg)](https://github.com/gablau/node-red-contrib-niu-cloud/issues)
[![License](https://img.shields.io/badge/license-MIT-blue.svg)](https://github.com/gablau/node-red-contrib-niu-cloud/blob/master/LICENSE)

[![NPM](https://nodei.co/npm/node-red-contrib-niu-cloud.png?downloads=true&downloadRank=true&stars=true)](https://www.npmjs.com/package/node-red-contrib-niu-cloud)

__________

## NIU Cloud connector for Node-RED
This library allows you to request information about your vehicle from the NIU Cloud. It handles many actions that can be performed on multiple vehicles. 

To install this library please search for "niu" in the node palette 

Requires Node.js 22 or later and Node-RED 3.0 or later.

### Supported actions

**Vehicle**\
**Vehicles** Get the first vehicle of the account.\
**Vehicle detail** Get vehicle details, e.g. the number of batteries.\
**Motor info (v5)** Get the current state of the vehicle, incl. position, tires, head light, charging time, dash cam.\
**Motor info (v3)** Get the current state of the vehicle (older API).\
**Overall Tally** Get overall tally of vehicle.\
**Ride statistics (week)** Get the mileage of this week, last week and total.\
**Cycling statistics** Get riding statistics per day, week or month (last 30 periods); `msg.period` overrides the period of the node.\
**Tire pressure** Get real time tire pressure and temperature (vehicles with tire gauge).\
**Power status** Get the power status of the vehicle.\
**Vehicle condition** Get the vehicle condition cards, as shown in the NIU app.\
**Unread messages** Get the number of unread vehicle messages and the latest message.

**Battery**\
**Battery info (v5)** Get battery info of vehicles with up to 3 batteries.\
**Battery info (v3)** Get battery info of vehicle (older API, max. 2 batteries).\
**Battery health** Get battery health of vehicle.\
**Battery history** Get the batteries currently used and used before.

**Tracks**\
**Tracks** Get the last 10 recorded tracks.\
**Track image** Get the map image of a track as a Buffer (`msg.payload`, MIME type in `msg.contentType`). The URL (`track_thumb` of a track) is read from `msg.url` or `msg.payload`; without URL the map of the last track is downloaded.

**Firmware and service**\
**FW Version** Get firmware version.\
**Update info** Get update information.\
**Smart service status** Get the end date and remaining days of the NIU smart service.

**Deprecated**\
**Vehicle position** No longer used by the NIU app: use **Motor info (v5)** (`postion`) instead.

For information on the data that all actions return, see the API description [here](https://github.com/gablau/niu-cloud-connector/blob/master/doc/API.md)

Errors are reported with the input message, so they can be handled with a **Catch** node.

### Changelog

See the [changelog](CHANGELOG.md) for all the details of each releases

### Node-RED palette

![Available Nodes](./docs/img/niu-cloud-palette.png)

### How to use

Set your Niu Cloud Account credential and click on "refresh token", then select a vehicle and save the config note.

![Information Panel](./docs/img/readme-config-niu.png)

On the node, select the desired action and inject any payload to retrieve information from the Niu cloud 

![Information Panel](./docs/img/readme-node-niu.png)

### Debug

Use the verbose `-v` flag when starting Node-RED to get more information
or use `node-red-log` and enable "Debug Logs" on Configuration Node as needed.

"Debug Cloud" prints every NIU Cloud response to the console: responses contain personal data
(vehicle position, VIN, tracks), so don't enable it in production.

__________


## Attributions

The **node-red-contrib-niu-cloud** uses the nodejs library [**niu-cloud-connector**](https://github.com/gablau/niu-cloud-connector)
(a fork of [BlueAndi/niu-cloud-connector](https://github.com/BlueAndi/niu-cloud-connector)) for all features.
It is bundled in [lib/niu-cloud-connector](lib/niu-cloud-connector).

## License
This project is released under The MIT License (MIT)
