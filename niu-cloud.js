module.exports = function (RED) {
  const CYCLING_PERIODS = ['day', 'week', 'month'];

  // Every action gets the connector client, the vehicle S/N and the input msg and returns
  // a promise of the connector result ({ client, result }). Unless noted, msg.payload = result.
  const ACTIONS = {
    // vehicle
    vehicles: (cloud) => cloud.getVehicles(),
    'vehicle-detail': (cloud, sn) => cloud.getVehicleDetail({ sn }),
    'motor-info': (cloud, sn) => cloud.getMotorInfo({ sn }),
    'motor-info-v5': (cloud, sn) => cloud.getMotorInfoV5({ sn }),
    'overall-tally': (cloud, sn) => cloud.getOverallTally({ sn }),
    'ride-stat': (cloud, sn) => cloud.getRideStat({ sn }),
    'cycling-statistics': (cloud, sn, msg, config) => cloud.getCyclingStatistics({
      sn,
      period: (typeof msg.period === 'string') ? msg.period : (config.period || 'day'),
    }),
    'tire-pressure': (cloud, sn) => cloud.getTirePressure({ sn }),
    'power-status': (cloud, sn) => cloud.getPowerStatus({ sn }),
    'vehicle-condition': (cloud, sn) => cloud.getVehicleCondition({ sn }),
    'unread-messages': (cloud, sn) => cloud.getUnreadMessages({ sn }),
    // battery
    'battery-info': (cloud, sn) => cloud.getBatteryInfo({ sn }),
    'battery-info-v5': (cloud, sn) => cloud.getBatteryInfoV5({ sn }),
    'battery-health': (cloud, sn) => cloud.getBatteryHealth({ sn }),
    'battery-history': (cloud, sn) => cloud.getBatteryHistory({ sn }),
    // tracks
    tracks: (cloud, sn) => cloud.getTracks({ sn, index: 0, pageSize: 10 }),
    'track-image': (cloud, sn, msg) => {
      let url;
      if (typeof msg.url === 'string') {
        url = msg.url;
      } else if (typeof msg.payload === 'string' && msg.payload.length > 0) {
        url = msg.payload;
      }
      if (url !== undefined) {
        return cloud.getTrackImage({ url });
      }
      // no URL given: map of the last track
      return cloud.getTracks({ sn, index: 0, pageSize: 1 }).then((res) => {
        const items = (res.result && Array.isArray(res.result.items)) ? res.result.items : [];
        if (items.length === 0 || typeof items[0].track_thumb !== 'string') {
          return Promise.reject(new Error('No track with a map image found'));
        }
        return cloud.getTrackImage({ url: items[0].track_thumb });
      });
    },
    // firmware and service
    'fw-version': (cloud, sn) => cloud.getFirmwareVersion({ sn }),
    'update-info': (cloud, sn) => cloud.getUpdateInfo({ sn }),
    'smart-service': (cloud, sn) => cloud.getSmartServiceStatus({ sn }),
    // deprecated by NIU, kept for existing flows
    'vehicle-pos': (cloud, sn) => cloud.getVehiclePos({ sn }),
  };

  function NiuCloudNode(config) {
    RED.nodes.createNode(this, config);
    const node = this;

    this.client = RED.nodes.getNode(config.client);

    node.status({
      fill: 'grey',
      shape: 'ring',
      text: 'Unknown',
    });

    // Handle status
    const onConnected = () => {
      node.status({
        fill: 'green',
        shape: 'dot',
        text: 'Connected',
      });
    };
    const onDisconnected = () => {
      node.status({
        fill: 'red',
        shape: 'ring',
        text: 'Connection error',
      });
    };
    if (this.client) {
      this.client.on('cloud-connected', onConnected);
      this.client.on('cloud-disconnected', onDisconnected);
    }

    // handle cloud request error
    function handleCloudRequestError(cloudError, name, done) {
      // the connector attaches the client to errors: never log or forward it
      let error = cloudError;
      if (typeof cloudError === 'object' && cloudError !== null && !(cloudError instanceof Error)) {
        const { client: _client, ...safeError } = cloudError; // eslint-disable-line no-unused-vars
        error = safeError;
      }

      let message = 'Unknown error';
      if (error instanceof Error) {
        message = error.message;
      } else if (error && error.error && typeof error.error.message === 'string') {
        message = error.error.message;
      } else if (error && typeof error.message === 'string') {
        message = error.message;
      }

      node.client.dbglog(`Niu cloud Request Error on ${name}: ${message}`);
      if (error && typeof error.debug === 'object') {
        node.client.dbglog(`Debug: ${error.debug.date} ${error.debug.funcName}`);
      }

      // check if token error
      if (/TOKEN ERROR/i.test(message)) {
        node.client.tokenError();
      }

      // reported with the msg, so it can be handled by a Catch node
      done(`NIU cloud ${name}: ${message}`);
    }

    function cloudLog(result, name) {
      if (typeof result === 'object' && result !== null) {
        // drop the client, the result is enough
        const { client: _client, ...res } = result; // eslint-disable-line no-unused-vars
        if (res.result && Buffer.isBuffer(res.result.data)) {
          res.result = { contentType: res.result.contentType, size: res.result.data.length };
        }
        node.client.dbglog(`cloudLog "${name}"`, res);
      } else {
        node.client.dbglog(`cloudLog "${name}"`, result);
      }
      return result;
    }

    // Handle input event
    node.on('input', (msg, send, done) => {
      const name = config.action;
      const action = ACTIONS[name];

      if (!node.client) {
        done('NIU cloud: missing connection configuration');
        return;
      }
      if (action === undefined) {
        done(`NIU cloud: unknown action "${name}"`);
        return;
      }
      if (name === 'cycling-statistics' && typeof msg.period === 'string' && !CYCLING_PERIODS.includes(msg.period)) {
        done(`NIU cloud ${name}: invalid msg.period "${msg.period}", use ${CYCLING_PERIODS.join(', ')}`);
        return;
      }

      node.client.dbglog(`Action: ${name}`);
      const { cloud } = node.client;

      cloud.setSessionToken({
        token: node.client.getToken(),
      }).then(() => action(cloud, node.client.vehicleSN, msg, config))
        .then((result) => cloudLog(result, name))
        .then((result) => {
          if (name === 'vehicles') {
            msg.payload = result.result[0];
          } else if (name === 'track-image') {
            msg.payload = result.result.data;
            msg.contentType = result.result.contentType;
          } else {
            msg.payload = result.result;
          }
          send(msg);
          done();
        })
        .catch((err) => {
          handleCloudRequestError(err, name, done);
        });
    });

    node.on('close', (removed, done) => {
      // the config node may outlive this node (partial deploy): don't leak listeners
      if (node.client) {
        node.client.removeListener('cloud-connected', onConnected);
        node.client.removeListener('cloud-disconnected', onDisconnected);
      }
      if (!removed) {
        node.status({
          fill: 'grey',
          shape: 'ring',
          text: 'Unknown',
        });
      }
      done();
    });
  }
  RED.nodes.registerType('niu-cloud', NiuCloudNode);
};
