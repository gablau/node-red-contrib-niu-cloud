const crypto = require("crypto");

/**
 * NIU cloud connector
 * @namespace
 */
const niuCloudConnector = {};

module.exports = niuCloudConnector;

/**
 * URL to NIU login, used for retrieving an access token.
 */
niuCloudConnector.AccountBaseUrl    = "https://account-fk.niu.com";

/**
 * URL to the NIU app API.
 */
niuCloudConnector.AppApiBaseUrl     = "https://app-api-fk.niu.com";

/**
 * Default timeout of a single HTTP request in ms.
 */
niuCloudConnector.DefaultRequestTimeout = 30000;

/**
 * Domains, a track image may be downloaded from (incl. their subdomains).
 */
niuCloudConnector.TrackImageDomains = [ "niu.com", "niucache.com" ];

/**
 * Max. size of a track image in byte.
 */
niuCloudConnector.TrackImageMaxSize = 10 * 1024 * 1024;

/**
 * Checks whether the URL is a HTTPS URL of a NIU domain.
 *
 * @param {URL} url - URL to check.
 *
 * @returns {boolean} If trusted, it will return true otherwise false.
 */
niuCloudConnector.isTrustedImageUrl = function(url) {
    var hostname = url.hostname.toLowerCase();

    if ("https:" !== url.protocol) {
        return false;
    }

    /* No credentials in the URL. */
    if (("" !== url.username) || ("" !== url.password)) {
        return false;
    }

    return niuCloudConnector.TrackImageDomains.some(function(domain) {
        return (hostname === domain) || hostname.endsWith("." + domain);
    });
};

/**
 * NIU cloud connector client.
 * 
 * @class
 */
niuCloudConnector.Client = function() {

    /** Enable/Disable debug output */
    this._isDebugMode = false;
    
    /** Session token.
     * Not enumerable, so it is not leaked when the client (or a result/error
     * object, which references the client) is serialized or logged.
     */
    Object.defineProperty(this, "_token", {
        value: "",
        writable: true,
        enumerable: false,
        configurable: false
    });

    /** Timeout of a single HTTP request in ms. */
    this._requestTimeout = niuCloudConnector.DefaultRequestTimeout;

    /** Accept language, used in HTTP request header. */
    this._acceptLanguage = "en-US";

    /** The NIU app version, which the niu-cloud-connector is derrived from. */
    this._niuAppVersion = "5.12.2";

    /** User agent, used in HTTP request header.
     * Same format as the NIU app, but without device model and Android version.
     */
    this._userAgent = "manager/" + this._niuAppVersion + " (android; Unknown);lang=" + this._acceptLanguage + ";clientIdentifier=Overseas";

    /** APP id used by the NIU app outside of China (international release).
     * The NIU app for China (domestic release) uses "niu_ktdrr960" instead.
     * Note: the account and app API base URLs of this library are the international
     * ones (-fk hosts); the hosts used in China are not verified.
     */
    this._appId = "niu_8xt1afu6";
};

/**
 * Utility function which returns the current time in the format hh:mm:ss.us.
 * 
 * @private
 * 
 * @returns {string} Current time in the format hh:mm:ss.us.
 */
niuCloudConnector.Client.prototype._getTime = function() {

    var now = new Date();

    var paddingHead = function(num, size) {
        var str = num + "";

        while (str.length < size) {
            str = "0" + str;
        }

        return str;
    };

    var paddingTail = function(num, size) {
        var str = num + "";

        while (str.length < size) {
            str = str + "0";
        }

        return str;
    };

    return "" + paddingHead(now.getHours(), 2) + ":" +
        paddingHead(now.getMinutes(), 2) + ":" +
        paddingHead(now.getSeconds(), 2) + "." +
        paddingTail(now.getMilliseconds(), 3);
};

/**
 * @typedef {Object} Error
 * @property {Object}   error
 * @property {string}   [error.message]
 */

/**
 * Build error object.
 * 
 * @private
 * 
 * @param {string | Object} errorInfo   - Error information.
 * @param {string}          funcName    - Name of the function, in which the error happened.
 * 
 * @returns {Object} Error object.
 */
niuCloudConnector.Client.prototype._error = function(errorInfo, funcName) {
    var error = {
        client: this,
        debug: {
            date: this._getTime(),
            funcName: funcName
        }
    };

    if ("string" === typeof errorInfo) {
        error.error = {
            message: errorInfo
        };
    } else if ("object" === typeof errorInfo) {
        error.error = errorInfo;
    } else {
        error.error = {
            message: "Invalid error info."
        };
    }

    return error;
};

/**
 * Enable/Disable the debug mode.
 * In the debug mode the whole HTTP response body is printed to console.
 * Warning: the response contains personal data (e.g. vehicle position,
 * VIN, tracks), therefore don't enable it in production.
 *
 * @param {boolean} enableDebugMode - Enable/Disable debug mode.
 *
 */
niuCloudConnector.Client.prototype.enableDebugMode = function(enableDebugMode) {
    this._isDebugMode = enableDebugMode;
};

/**
 * Set the timeout of a single HTTP request.
 *
 * @param {number} timeout - Timeout in ms (must be greater than 0).
 *
 */
niuCloudConnector.Client.prototype.setRequestTimeout = function(timeout) {
    if (("number" === typeof timeout) && (0 < timeout)) {
        this._requestTimeout = timeout;
    }
};

/**
 * Make a HTTP request and parse the JSON response.
 * Only network failures and timeouts are reported as fetch errors, so the
 * caller gets the specific error of every following processing step.
 *
 * @private
 *
 * @param {string}  url         - Request URL.
 * @param {Object}  reqOptions  - Fetch options.
 * @param {string}  funcName    - Name of the calling function, used for errors.
 *
 * @returns {Promise} Parsed JSON response body.
 */
niuCloudConnector.Client.prototype._fetchJson = function(url, reqOptions, funcName) {
    var _this = this;

    reqOptions.signal = AbortSignal.timeout(this._requestTimeout);

    return fetch(url, reqOptions).then(function(res) {

        if (200 !== res.status) {
            return Promise.reject(_this._error("Bad request (HTTP " + res.status + ").", funcName));
        }

        return res.json().then(function(body) {

            if ((null === body) || ("object" !== typeof body)) {
                return Promise.reject(_this._error("Invalid response.", funcName));
            }

            return body;

        }, function() {
            return Promise.reject(_this._error("Invalid JSON in response.", funcName));
        });

    }, function(err) {

        if ((null !== err) && ("object" === typeof err) && ("TimeoutError" === err.name)) {
            return Promise.reject(_this._error("Request timeout.", funcName));
        }

        return Promise.reject(_this._error("Fetch error.", funcName));
    });
};

/**
 * @typedef {Promise} Token
 * @property {niuCloudConnector.Client} client  - Client
 * @property {string}                   result  - Session token
 */

/**
 * Create a session token, to get access to the cloud API.
 * 
 * @param {Object}  options             - Options.
 * @param {string}  options.account     - EMail address or mobile phone number or username.
 * @param {string}  options.password    - Account password.
 * 
 * @returns {Token} Session token.
 */
niuCloudConnector.Client.prototype.createSessionToken = function(options) {
    const funcName    = "createSessionToken()";
    var _this       = this;

    var body        = null;

    if ((null === options) || ("object" !== typeof options)) {
        return Promise.reject(this._error("Options is missing.", funcName));
    }

    if ("string" !== typeof options.account) {
        return Promise.reject(this._error("Account is missing.", funcName));
    }

    if ("string" !== typeof options.password) {
        return Promise.reject(this._error("Password is missing.", funcName));
    }

    /* Build a new request body, so the caller's options object is never
     * modified (it shall not contain the password hash afterwards).
     */
    body = {
        account: options.account,
        /* Password must be sent as md5 hash, required by the NIU cloud API. */
        password: crypto.createHash("md5").update(options.password).digest("hex"),
        grant_type: "password",
        scope: "base",
        app_id: this._appId
    };

    /* Sent form URL encoded, like the NIU app does. */
    return this._fetchJson(niuCloudConnector.AccountBaseUrl + "/v3/api/oauth2/token", {
        method: "POST",
        body: new URLSearchParams(body).toString(),
        headers: {
            "Content-type": "application/x-www-form-urlencoded",
            "user-agent": this._userAgent
        }
    }, funcName).then(function(res) {

        if (("number" === typeof res.status) &&
            (0 !== res.status)) {
            return Promise.reject(_this._error("Invalid login data.", funcName));
        }

        if ((null === res.data) ||
            ("object" !== typeof res.data) ||
            (null === res.data.token) ||
            ("object" !== typeof res.data.token) ||
            ("string" !== typeof res.data.token.access_token) ||
            (0 === res.data.token.access_token.length)) {
            return Promise.reject(_this._error("Token is empty in response.", funcName));
        }

        _this._token = res.data.token.access_token;

        return Promise.resolve({
            client: _this,
            result: res.data.token.access_token
        });
    });
};

/**
 * Set a previous created session token, to get access to the cloud API.
 * 
 * @param {Object}  options         - Options.
 * @param {string}  options.token   - Session token.
 * 
 * @returns {Promise} Nothing.
 */
niuCloudConnector.Client.prototype.setSessionToken = function(options) {
    const funcName    = "setSessionToken()";

    if ("object" !== typeof options) {
        return Promise.reject(this._error("Options is missing.", funcName));
    }

    if ("string" !== typeof options.token) {
        return Promise.reject(this._error("Token is missing.", funcName));
    }

    this._token = options.token;

    return Promise.resolve({
        client: this,
        result: null
    });
};

/**
 * Make a HTTP request.
 * Note, the response will always be in JSON format.
 * 
 * @private
 * 
 * @param {Object}  options             - Options.
 * @param {string}  options.method      - HTTP method ("GET", "POST", etc.).
 * @param {string}  options.path        - The path is the relative request URI, which will be appended to the base URI.
 * @param {Object}  [options.headers]   - HTTP request headers.
 * @param {Object}  [options.data]      - HTTP body data, sent as JSON.
 * @param {Object}  [options.form]      - HTTP body data, sent form URL encoded (instead of data).
 *
 * @returns {Promise} Requested data.
 */
niuCloudConnector.Client.prototype._makeRequest = function(options) {
    const funcName    = "_makeRequest()";
    var _this       = this;
    var reqOptions  = {
        method: "",
        headers: {
            "Content-type": "application/json; charset=UTF-8"
        }
    };

    if ((null === options) || ("object" !== typeof options)) {
        return Promise.reject(this._error("Options is missing.", funcName));
    }

    if ("string" !== typeof options.method) {
        return Promise.reject(this._error("HTTP method is missing.", funcName));
    }

    if ("string" !== typeof options.path) {
        return Promise.reject(this._error("Path is missing.", funcName));
    }

    reqOptions.method   = options.method;

    if ("object" === typeof options.headers) {
        reqOptions.headers = { ...reqOptions.headers, ...options.headers };
    }

    if ((null !== options.form) && ("object" === typeof options.form)) {
        reqOptions.headers["Content-type"] = "application/x-www-form-urlencoded";
        reqOptions.body = new URLSearchParams(options.form).toString();
    } else if ((null !== options.data) && ("object" === typeof options.data)) {
        reqOptions.body = JSON.stringify(options.data);
    }

    return this._fetchJson(niuCloudConnector.AppApiBaseUrl + options.path, reqOptions, funcName).then(function(res) {
        var description = "";

        if (true === _this._isDebugMode) {
            console.log(res);
        }

        /* Any error?
         * See com.niu.cloud.o.w.j.a()
         */
        if ((   0 !== res.status) &&
            ( 200 !== res.status) &&
            (1325 !== res.status) &&
            (1327 !== res.status)) {

            /* Error description priority: desc, message, trace. */
            if (("string" === typeof res.desc) && (0 < res.desc.length)) {

                description = res.desc;

            } else if (("string" === typeof res.message) && (0 < res.message.length)) {

                description = res.message;

            } else if ("string" === typeof res.trace) {

                description = res.trace;

            } else if ((null !== res.trace) &&
                       ("object" === typeof res.trace) &&
                       ("string" === typeof res.trace.message)) {

                description = res.trace.message;
            }

            if (0 === description.length) {
                description = "Unknown error (status " + res.status + ").";
            }

            return Promise.reject(_this._error(description, funcName));
        }

        return Promise.resolve({
            client: _this,
            result: res.data
        });
    });
};

/* ------------------------------- */
/* ---------- Motor Info --------- */
/* ---------- /motoinfo  --------- */
/* ------------------------------- */

/**
 * @typedef {Promise} Vehicles
 * @property {niuCloudConnector.Client} client                        - Client
 * @property {Object[]}                 result                        - Response data
 * @property {string}                   result.sn                     - Vehicle serial number
 * @property {string}                   result.specialEdition         - ?
 * @property {string}                   result.vehicleColorImg        - URL to vehicle color image
 * @property {string}                   result.vehicleLogoImg         - URL to vehicle logo image
 * @property {string}                   result.vehicleTypeId          - Vehicle type id
 * @property {string}                   result.indexHeaderBg          - URL to background image
 * @property {string}                   result.scootorImg             - URL to vehicle image
 * @property {string}                   result.batteryInfoBg          - URL to battery info background image
 * @property {string}                   result.myPageHeaderBg         - URL to my page header background
 * @property {string}                   result.listScooterImg         - URL to scooter list background image
 * @property {string}                   result.name                   - Vehicle name, given by the user
 * @property {string}                   result.frameNo                - Vehicle identification number (VIN)
 * @property {string}                   result.engineNo               - Engine identification number
 * @property {boolean}                  result.isSelected             - ?
 * @property {boolean}                  result.isMaster               - ?
 * @property {number}                   result.bindNum                - ?
 * @property {boolean}                  result.renovated              - ?
 * @property {number}                   result.bindDate               - ? timestamp in epoch unix timestamp format (13 digits)
 * @property {boolean}                  result.isShow                 - ?
 * @property {boolean}                  result.isLite                 - ?
 * @property {number}                   result.gpsTimestamp           - GPS timestamp in epoch unix timestamp format (13 digits)
 * @property {number}                   result.infoTimestamp          - Info timestamp in epoch unix timestamp format (13 digits)
 * @property {string}                   result.productType            - Product type, e.g. "native"
 * @property {string}                   result.process                - ?
 * @property {string}                   result.brand                  - ?
 * @property {boolean}                  result.isDoubleBattery        - Vehicle has one or two batteries
 * @property {Object[]}                 result.features               - List of features
 * @property {string}                   result.features.featureName   - Feature name
 * @property {boolean}                  result.features.isSupport     - ?
 * @property {string}                   result.features.switch_status - ?
 * @property {string}                   result.type                   - Vehicle model, e.g. "NGT  Black with Red Stripes"
 */

/**
 * Get a list of vehicles.
 * Note, the NIU app uses /v5/scooter/list instead, which has different property names. See also getVehicleDetail().
 * 
 * @returns {Vehicles} Vehicles.
 */
niuCloudConnector.Client.prototype.getVehicles = function() {
    const funcName = "getVehicles()";

    if (0 === this._token.length) {
        return Promise.reject(this._error("No valid token available.", funcName));
    }

    return this._makeRequest({
        method: "POST",
        path: "/motoinfo/list",
        headers: {
            "accept-language": this._acceptLanguage,
            "token": this._token,
            "user-agent": this._userAgent
        }
    });
};

/**
 * @typedef {Promise} VehicleDetail
 * @property {niuCloudConnector.Client} client                          - Client
 * @property {Object}                   result                          - Response data (only the main properties are listed)
 * @property {string}                   result.sn_id                    - Vehicle serial number
 * @property {string}                   result.scooter_name             - Vehicle name, given by the user
 * @property {string}                   result.sku_name                 - Vehicle model
 * @property {string}                   result.product_type             - Product type
 * @property {string}                   result.carframe_id              - Vehicle identification number (VIN)
 * @property {string}                   result.engine_num               - Engine identification number
 * @property {number}                   result.battery_nums             - Number of batteries (1, 2 or 3)
 * @property {boolean}                  result.is_double_battery        - Vehicle has two batteries
 * @property {boolean}                  result.is_battery_li            - Lithium battery
 * @property {string}                   result.battery_capacity         - Battery capacity
 * @property {string}                   result.battery_specification    - Battery specification
 * @property {number}                   result.battery_cycle            - Battery charging cycles
 * @property {number}                   result.battery_level            - Battery level in percent
 * @property {number}                   result.estimated_mileage        - Estimated mileage in km
 * @property {number}                   result.mileage                  - Total mileage
 * @property {string}                   result.BMS_firmware_ver         - BMS firmware version
 * @property {string}                   result.soft_version             - Software version
 * @property {string}                   result.device_version           - Device version
 * @property {string}                   result.scooter_location_city    - City of the vehicle location (personal data)
 * @property {number}                   result.bind_count               - Number of bound users
 * @property {number}                   result.bind_date                - Bind date in unix timestamp epoch format (13 digits)
 * @property {boolean}                  result.isMaster                 - Is the user the vehicle owner
 * @property {Object[]}                 result.features                 - List of features
 * @property {string}                   result.features.featureName     - Feature name
 * @property {boolean}                  result.features.isSupport       - Feature is supported
 * @property {string}                   result.features.switch_status   - Feature switch status
 * @property {string}                   result.speed_unit               - Speed unit
 * @property {number}                   result.gb_standard              - ?
 */

/**
 * Get the details of a vehicle, e.g. the number of batteries.
 * Note, the response contains personal data (e.g. the city of the vehicle).
 *
 * @param {Object}  options     - Options.
 * @param {string}  options.sn  - Vehicle serial number.
 *
 * @returns {VehicleDetail} Vehicle details.
 */
niuCloudConnector.Client.prototype.getVehicleDetail = function(options) {
    const funcName = "getVehicleDetail()";

    if (0 === this._token.length) {
        return Promise.reject(this._error("No valid token available.", funcName));
    }

    if ((null === options) || ("object" !== typeof options)) {
        return Promise.reject(this._error("Options is missing.", funcName));
    }

    if ("string" !== typeof options.sn) {
        return Promise.reject(this._error("Vehicle serial number is missing.", funcName));
    }

    return this._makeRequest({
        method: "GET",
        path: "/v5/scooter/detail/" + encodeURIComponent(options.sn),
        headers: {
            "accept-language": this._acceptLanguage,
            "token": this._token,
            "user-agent": this._userAgent
        }
    });
};

/**
 * @typedef {Promise} VehiclePos
 * @property {niuCloudConnector.Client} client              - Client
 * @property {Object}                   result              - Response data
 * @property {number}                   result.lat          - Latitude in decimal degree (WGS 84)
 * @property {number}                   result.lng          - Longitude in decimal degree (WGS 84)
 * @property {number}                   result.timestamp    - Timestamp in unix timestamp epoch format (13 digits)
 * @property {number}                   result.gps          - ?
 * @property {number}                   result.gpsPrecision - GPS precision
 */

/**
 * Get current position of a vehicle.
 *
 * @deprecated The NIU app doesn't use this endpoint anymore. Use getMotorInfoV5() (result.postion) instead.
 *
 * @param {Object}  options     - Options.
 * @param {string}  options.sn  - Vehicle serial number.
 * 
 * @returns {VehiclePos} Vehicle position.
 */
niuCloudConnector.Client.prototype.getVehiclePos = function(options) {
    const funcName = "getVehiclePos()";

    if (0 === this._token.length) {
        return Promise.reject(this._error("No valid token available.", funcName));
    }

    if ("object" !== typeof options) {
        return Promise.reject(this._error("Options is missing.", funcName));
    }

    if ("string" !== typeof options.sn) {
        return Promise.reject(this._error("Vehicle serial number is missing.", funcName));
    }

    return this._makeRequest({
        method: "POST",
        path: "/motoinfo/currentpos",
        headers: {
            "accept-language": this._acceptLanguage,
            "token": this._token,
            "user-agent": this._userAgent
        },
        data: {
            sn: options.sn
        }
    });
};

/**
 * @typedef {Promise} OverallTally
 * @property {niuCloudConnector.Client} client               - Client
 * @property {Object}                   result               - Response data
 * @property {number}                   result.bindDaysCount - Number of days the vehicle is at the customer
 * @property {number}                   result.totalMileage  - Total mileage in km
 * 
 */

/**
 * Get overall tally of vehicle.
 * 
 * @param {Object}  options     - Options.
 * @param {string}  options.sn  - Vehicle serial number.
 * 
 * @returns {OverallTally} Overall tally.
 */
niuCloudConnector.Client.prototype.getOverallTally = function(options) {
    const funcName = "getOverallTally()";

    if (0 === this._token.length) {
        return Promise.reject(this._error("No valid token available.", funcName));
    }

    if ("object" !== typeof options) {
        return Promise.reject(this._error("Options is missing.", funcName));
    }

    if ("string" !== typeof options.sn) {
        return Promise.reject(this._error("Vehicle serial number is missing.", funcName));
    }

    return this._makeRequest({
        method: "POST",
        path: "/v5/motor/overallTally",
        headers: {
            "accept-language": this._acceptLanguage,
            "token": this._token,
            "user-agent": this._userAgent
        },
        data: {
            sn: options.sn
        }
    });
};

/**
 * @typedef {Promise} TrackDetail
 * @property {niuCloudConnector.Client} client                 - Client
 * @property {Object}                   result                 - Response data
 * @property {?Object[]}                result.trackItems      - Track items (end point at index 0), may be null if the NIU cloud provides no track points
 * @property {number}                   result.trackItems.lng  - Longitude in decimal degree (WGS 84)
 * @property {number}                   result.trackItems.lat  - Latitude in decimal degree (WGS 84)
 * @property {number}                   result.trackItems.date - Date in unix timestamp epoch format (13 digits)
 * @property {Object}                   result.startPoint      - Start point
 * @property {string}                   result.startPoint.lng  - Longitude in decimal degree (WGS 84)
 * @property {string}                   result.startPoint.lat  - Latitude in decimal degree (WGS 84)
 * @property {Object}                   result.lastPoint       - Start point
 * @property {string}                   result.lastPoint.lng   - Longitude in decimal degree (WGS 84)
 * @property {string}                   result.lastPoint.lat   - Latitude in decimal degree (WGS 84)
 * @property {string}                   result.startTime       - Start time in unix timestamp epoch format (13 digits)
 * @property {string}                   result.lastDate        - Last time in unix timestamp epoch format (13 digits)
 */

/**
 * Get track details.
 *
 * @deprecated The NIU app doesn't use this endpoint anymore (it uses /v5/track/detail/v3, which provides no data for vehicle tracks).
 * It still works, but the NIU cloud provides only the start and end point (trackItems is null). Use getTrackImage() for the map.
 * 
 * @param {Object}  options             - Options.
 * @param {string}  options.sn          - Vehicle serial number.
 * @param {string}  options.trackId     - Track identification number.
 * @param {string}  options.trackDate   - Track date in yyyymmdd format.
 * 
 * @returns {TrackDetail} Track detail.
 */
niuCloudConnector.Client.prototype.getTrackDetail = function(options) {
    const funcName = "getTrackDetail()";

    if (0 === this._token.length) {
        return Promise.reject(this._error("No valid token available.", funcName));
    }

    if ("object" !== typeof options) {
        return Promise.reject(this._error("Options is missing.", funcName));
    }

    if ("string" !== typeof options.sn) {
        return Promise.reject(this._error("Vehicle serial number is missing.", funcName));
    }

    if ("string" !== typeof options.trackId) {
        return Promise.reject(this._error("Track ID is missing.", funcName));
    }

    if ("string" !== typeof options.trackDate) {
        return Promise.reject(this._error("Track date is missing.", funcName));
    }

    return this._makeRequest({
        method: "POST",
        path: "/v5/track/detail",
        headers: {
            "accept-language": this._acceptLanguage,
            "token": this._token,
            "user-agent": this._userAgent
        },
        data: {
            sn: options.sn,
            trackId: options.trackId,
            date: options.trackDate
        }
    });
};

/* ------------------------------------ */
/* ---------- Motor Data     ---------- */
/* ---------- /v3/motor_data ---------- */
/* ------------------------------------ */

/**
 * @typedef {Object} CompartmentBatteryInfo
 * @property {Object[]} items               - ?
 * @property {number}   items.x             - ?
 * @property {number}   items.y             - ?
 * @property {number}   items.z             - ?
 * @property {number}   totalPoint          - Number of items
 * @property {string}   bmsId               - Battery management identification number
 * @property {boolean}  isConnected         - Is battery connected or not
 * @property {number}   batteryCharging     - State of charge in percent
 * @property {string}   chargedTimes        - Charging cycles
 * @property {number}   temperature         - Battery temperature in degree celsius
 * @property {string}   temperatureDesc     - Battery temperature status
 * @property {number}   energyConsumedTody  - Energy consumption of today
 * @property {string}   gradeBattery        - Battery grade points
 */

/**
 * @typedef {Promise} BatteryInfo
 * @property {niuCloudConnector.Client} client                          - Client
 * @property {Object}                   result                          - Response data
 * @property {Object}                   result.batteries                - Batteries
 * @property {CompartmentBatteryInfo}   result.batteries.compartmentA   - Battery of compartment A
 * @property {CompartmentBatteryInfo}   [result.batteries.compartmentB] - Battery of compartment B
 * @property {number}                   result.isCharging               - Is charging
 * @property {string}                   result.centreCtrlBattery        - Centre control battery
 * @property {boolean}                  result.batteryDetail            - Battery detail
 * @property {number}                   result.estimatedMileage         - Estimated mileage in km
 */

/**
 * Get battery info of vehicle.
 * Note, it supports max. 2 batteries (compartment A and B). For vehicles with
 * 3 batteries use getBatteryInfoV5().
 *
 * @param {Object}  options     - Options.
 * @param {string}  options.sn  - Vehicle serial number.
 * 
 * @returns {BatteryInfo} Battery info.
 */
niuCloudConnector.Client.prototype.getBatteryInfo = function(options) {
    const funcName = "getBatteryInfo()";

    if (0 === this._token.length) {
        return Promise.reject(this._error("No valid token available.", funcName));
    }

    if ("object" !== typeof options) {
        return Promise.reject(this._error("Options is missing.", funcName));
    }

    if ("string" !== typeof options.sn) {
        return Promise.reject(this._error("Vehicle serial number is missing.", funcName));
    }

    return this._makeRequest({
        method: "GET",
        path: "/v3/motor_data/battery_info?" + new URLSearchParams({ sn: options.sn }),
        headers: {
            "accept-language": this._acceptLanguage,
            "token": this._token,
            "user-agent": this._userAgent
        }
    });
};

/**
 * @typedef {Object} BatteryInfoV5Battery
 * @property {string}   bms_id                      - Battery management system identification number
 * @property {boolean}  is_connected                - Is battery connected or not
 * @property {number}   battery_charging            - State of charge in percent
 * @property {string}   battery_cycle               - Charging cycles
 * @property {number}   battery_total_mileage       - Total mileage of the battery in m
 * @property {number}   battery_temperature         - Battery temperature in degree celsius
 * @property {string}   temperature_desc            - Battery temperature status, e.g. "normal"
 * @property {string}   bms_soh_rt                  - State of health (empty if not supported by the battery)
 * @property {string}   bms_bat_to_cap              - ? (empty if not supported by the battery)
 * @property {string}   bms_self_disc_rt            - Self discharge rate (empty if not supported by the battery)
 * @property {string}   bms_accumulated_dc_energy   - Accumulated discharge energy (empty if not supported by the battery)
 * @property {string}   bms_accumulated_c_energy    - Accumulated charge energy (empty if not supported by the battery)
 * @property {string}   bms_doop_dc_count           - ? (empty if not supported by the battery)
 * @property {string}   bms_extreme_dc_timer        - ? (empty if not supported by the battery)
 * @property {string}   bms_extreme_c_timer         - ? (empty if not supported by the battery)
 * @property {string}   bms_rated_vlt               - Rated voltage (empty if not supported by the battery)
 */

/**
 * @typedef {Promise} BatteryInfoV5
 * @property {niuCloudConnector.Client} client                              - Client
 * @property {Object}                   result                              - Response data
 * @property {BatteryInfoV5Battery}     result.batteryA                     - Battery A
 * @property {BatteryInfoV5Battery}     [result.batteryB]                   - Battery B (vehicles with 2 or 3 batteries)
 * @property {BatteryInfoV5Battery}     [result.batteryC]                   - Battery C (vehicles with 3 batteries)
 * @property {string}                   result.battery_total_mileage        - Total mileage in m
 * @property {string}                   result.dynamic_estimated_mileage    - Estimated mileage in km, based on the current consumption
 * @property {string}                   result.standard_estimated_mileage   - Estimated mileage in km, based on the standard consumption
 * @property {number}                   result.current_power_consumption    - Current power consumption
 * @property {number}                   result.energy_consumption_Wh        - Energy consumption in Wh
 * @property {number}                   result.energy_consumption_perc      - Energy consumption in percent
 * @property {string}                   result.last_charge_num              - State of charge in percent after the last charging
 * @property {string}                   result.last_charge_time             - Time of the last charging in unix timestamp epoch format (13 digits)
 * @property {number}                   result.slave_battery_charging       - ?
 * @property {number[]}                 result.mos_battery_charging         - State of charge history of the last 30 days
 * @property {number[]}                 result.OH_Km_battery_charging       - State of charge history of the last 100 km
 * @property {boolean}                  result.battery_cycle_show           - Battery cycles are available
 * @property {boolean}                  result.battery_temperature_show     - Battery temperature is available
 */

/**
 * Get battery info of vehicle, using the v5 API.
 * It supports vehicles with up to 3 batteries (batteryA, batteryB, batteryC)
 * and contains additional data like total mileage per battery and energy consumption.
 *
 * @param {Object}  options     - Options.
 * @param {string}  options.sn  - Vehicle serial number.
 *
 * @returns {BatteryInfoV5} Battery info.
 */
niuCloudConnector.Client.prototype.getBatteryInfoV5 = function(options) {
    const funcName = "getBatteryInfoV5()";

    if (0 === this._token.length) {
        return Promise.reject(this._error("No valid token available.", funcName));
    }

    if ((null === options) || ("object" !== typeof options)) {
        return Promise.reject(this._error("Options is missing.", funcName));
    }

    if ("string" !== typeof options.sn) {
        return Promise.reject(this._error("Vehicle serial number is missing.", funcName));
    }

    return this._makeRequest({
        method: "GET",
        path: "/v5/service/battery/get_battery_info?" + new URLSearchParams({
            sn: options.sn,
            mileageType: "KM",
            newFlag: "1"
        }),
        headers: {
            "accept-language": this._acceptLanguage,
            "token": this._token,
            "user-agent": this._userAgent
        }
    });
};

/**
 * @typedef {Object} CompartmentBatteryInfoHealth
 * @property {string}   bmsId                       - Battery management system identification number
 * @property {boolean}  isConnected                 - Is connected or not
 * @property {string}   gradeBattery                - Battery grade points
 * @property {Object[]} faults                      - List of faults
 * @property {Object[]} healthRecords               - List of health records
 * @property {string}   healthRecords.result        - Battery lost grade points
 * @property {string}   healthRecords.chargeCount   - Charging cycles
 * @property {string}   healthRecords.color         - HTML color in #RGB format
 * @property {number}   healthRecords.time          - Timestamp in unix timstamp epoch format (13 digits)
 * @property {string}   healthRecords.name          - Name
 */

/**
 * @typedef {Promise} BatteryInfoHealth
 * @property {niuCloudConnector.Client}     client                          - Client
 * @property {Object}                       result                          - Response data
 * @property {Object}                       result.batteries                - Batteries
 * @property {CompartmentBatteryInfoHealth} result.batteries.compartmentA   - Battery compartment A
 * @property {CompartmentBatteryInfoHealth} [result.batteries.compartmentB] - Battery compratment B
 * @property {boolean}                      result.isDoubleBattery          - Vehicle has one or two batteries
 */

/**
 * Get battery health of vehicle.
 * Note, it supports max. 2 batteries (compartment A and B).
 * 
 * @param {Object}  options     - Options.
 * @param {string}  options.sn  - Vehicle serial number.
 * 
 * @returns {BatteryInfoHealth} Battery info health.
 */
niuCloudConnector.Client.prototype.getBatteryHealth = function(options) {
    const funcName = "getBatteryHealth()";

    if (0 === this._token.length) {
        return Promise.reject(this._error("No valid token available.", funcName));
    }

    if ("object" !== typeof options) {
        return Promise.reject(this._error("Options is missing.", funcName));
    }

    if ("string" !== typeof options.sn) {
        return Promise.reject(this._error("Vehicle serial number is missing.", funcName));
    }

    return this._makeRequest({
        method: "GET",
        path: "/v3/motor_data/battery_info/health?" + new URLSearchParams({ sn: options.sn }),
        headers: {
            "accept-language": this._acceptLanguage,
            "token": this._token,
            "user-agent": this._userAgent
        }
    });
};

/**
 * @typedef {Object} BatteryChartData
 * @property {string}   m   - Mileage in km
 * @property {string}   b   - Battery SOC in percent
 */

/**
 * @typedef {Promise} BatteryChart
 * @property {niuCloudConnector.Client} client                 - Client
 * @property {Object}                   result                 - Response data
 * @property {BatteryChartData}         result.items1          - Battery data 1
 * @property {BatteryChartData}         [result.items2]        - Battery data 2
 * @property {boolean}                  result.isDoubleBattery - Vehicle has one or two batteries
 */

/**
 * Get battery chart data.
 * 
 * @param {Object}  options             - Options.
 * @param {string}  options.sn          - Vehicle serial number.
 * @param {number}  options.bmsId       - Selects the battery: 1: battery A / 2: battery B (vehicles with 2 batteries), 3: vehicles with 1 battery (as the NIU app does).
 * @param {number}  options.page        - The page number selects the data. Start always with 1.
 * @param {string}  options.pageSize    - 'A' or 'B'. Using 'B' instead of 'A' results in getting more data at once.
 * @param {number}  options.pageLength  - [1; 2]. Controls whether the result contains a second array of data.
 * 
 * @returns {BatteryChart} Battery chart information.
 */
niuCloudConnector.Client.prototype.getBatteryChart = function(options) {
    const funcName = "getBatteryChart()";

    if (0 === this._token.length) {
        return Promise.reject(this._error("No valid token available.", funcName));
    }

    if ("object" !== typeof options) {
        return Promise.reject(this._error("Options is missing.", funcName));
    }

    if ("string" !== typeof options.sn) {
        return Promise.reject(this._error("Vehicle serial number is missing.", funcName));
    }

    if ("number" !== typeof options.bmsId) {
        return Promise.reject(this._error("BMS id is missing.", funcName));
    }

    if ("number" !== typeof options.page) {
        return Promise.reject(this._error("Page is missing.", funcName));
    }

    if ("string" !== typeof options.pageSize) {
        return Promise.reject(this._error("Page size is missing.", funcName));
    }

    if ("number" !== typeof options.pageLength) {
        return Promise.reject(this._error("Page length is missing.", funcName));
    }

    return this._makeRequest({
        method: "GET",
        path: "/v5/scooter/battery/chart?" + new URLSearchParams({
            sn: options.sn,
            bmsId: options.bmsId,
            page: options.page,
            page_size: options.pageSize,
            pageLength: options.pageLength
        }),
        headers: {
            "accept-language": this._acceptLanguage,
            "token": this._token,
            "user-agent": this._userAgent
        }
    });
};

/**
 * Riding statistics periods and their NIU cloud "sortby" value.
 */
niuCloudConnector.CyclingStatisticsPeriods = {
    day: 1,
    week: 2,
    month: 3
};

/**
 * @typedef {Object} CyclingStatisticsItem
 * @property {string}   date            - Day "yyyymmdd" or period "yyyymmdd/yyyymmdd" (week, month)
 * @property {string}   everdayMileage  - Mileage in km (numeric string)
 * @property {string}   ridingTime      - Riding time in s (numeric string)
 * @property {string}   AvgSpeed        - Average speed in km/h (numeric string)
 * @property {string}   maxSpeed        - Max. speed in km/h (numeric string)
 */

/**
 * @typedef {Promise} CyclingStatistics
 * @property {niuCloudConnector.Client} client          - Client
 * @property {Object}                   result          - Response data
 * @property {CyclingStatisticsItem[]}  result.items    - Statistics of the last 30 periods, newest first
 */

/**
 * Get riding statistics per day, week or month.
 *
 * @param {Object}  options             - Options.
 * @param {string}  options.sn          - Vehicle serial number.
 * @param {string}  [options.period]    - Period: "day" (default), "week" or "month".
 *
 * @returns {CyclingStatistics} Riding statistics.
 */
niuCloudConnector.Client.prototype.getCyclingStatistics = function(options) {
    const funcName = "getCyclingStatistics()";
    var period = "day";

    if (0 === this._token.length) {
        return Promise.reject(this._error("No valid token available.", funcName));
    }

    if ((null === options) || ("object" !== typeof options)) {
        return Promise.reject(this._error("Options is missing.", funcName));
    }

    if ("string" !== typeof options.sn) {
        return Promise.reject(this._error("Vehicle serial number is missing.", funcName));
    }

    if (undefined !== options.period) {
        period = options.period;
    }

    if (false === Object.prototype.hasOwnProperty.call(niuCloudConnector.CyclingStatisticsPeriods, period)) {
        return Promise.reject(this._error("Invalid period, use \"day\", \"week\" or \"month\".", funcName));
    }

    return this._makeRequest({
        method: "GET",
        path: "/v3/motor_data/cycling_statistics?" + new URLSearchParams({
            sortby: niuCloudConnector.CyclingStatisticsPeriods[period],
            sn: options.sn
        }),
        headers: {
            "accept-language": this._acceptLanguage,
            "token": this._token,
            "user-agent": this._userAgent
        }
    });
};

/**
 * @typedef {Object} CompartmentMotorData
 * @property {string}   bmsId           - Battery management system identification number
 * @property {boolean}  isConnected     - Battery is connected or not
 * @property {number}   batteryCharging - Battery is charging or not
 * @property {string}   gradeBattery    - Battery grade points
 */

/**
 * @typedef {Promise} MotorData
 * @property {niuCloudConnector.Client} client                          - Client
 * @property {Object}                   result                          - Response data
 * @property {number}                   result.isCharging               - Is charging
 * @property {number}                   result.lockStatus               - Lock status
 * @property {number}                   result.isAccOn                  - Is adaptive cruise control on or not
 * @property {number}                   result.isFortificationOn        - Is fortification on or not
 * @property {boolean}                  result.isConnected              - Is connected or not
 * @property {Object}                   result.postion                  - Current position
 * @property {number}                   result.postion.lat              - Latitude in decimal degree (WGS 84)
 * @property {number}                   result.postion.lng              - Longitude in decimal degree (WGS 84)
 * @property {number}                   result.hdop                     - Horizontal dilution of precision [0; 50]. A good HDOP is up to 2.5. For navigation a value up to 8 is acceptable.
 * @property {number}                   result.time                     - Time in unix timestamp epoch format (13 digits)
 * @property {Object}                   result.batteries                - Batteries
 * @property {CompartmentMotorData}     result.batteries.compartmentA   - Battery compartment A
 * @property {CompartmentMotorData}     [result.batteries.compartmentB] - Battery compartment B
 * @property {CompartmentMotorData}     [result.batteries.compartmentC] - Battery compartment C (vehicles with 3 batteries)
 * @property {string}                   result.leftTime                 - Left time
 * @property {number}                   result.estimatedMileage         - Estimated mileage in km
 * @property {number}                   result.gpsTimestamp             - GPS timestamp in unix timestamp epoch format (13 digits)
 * @property {number}                   result.infoTimestamp            - Info timestamp in unix timestamp epoch format (13 digits)
 * @property {number}                   result.nowSpeed                 - Current speed in km/h
 * @property {boolean}                  result.batteryDetail            - Battery detail
 * @property {number}                   result.centreCtrlBattery        - Centre control battery
 * @property {number}                   result.ss_protocol_ver          - SS protocol version
 * @property {string}                   result.ss_online_sta            - SS online status
 * @property {number}                   result.gps                      - GPS signal strength
 * @property {number}                   result.gsm                      - GSM signal strength
 * @property {Object}                   result.lastTrack                - Last track information
 * @property {number}                   result.lastTrack.ridingTime     - Riding time in s
 * @property {number}                   result.lastTrack.distance       - Distance in m
 * @property {number}                   result.lastTrack.time           - Timestamp in unix timestamp epoch format (13 digits)
 */

/**
 * Get motor info of vehicle.
 * Note, the NIU app uses only the v5 API anymore, see getMotorInfoV5().
 * 
 * @param {Object}  options     - Options.
 * @param {string}  options.sn  - Vehicle serial number.
 * 
 * @returns {MotorData} Motor data.
 */
niuCloudConnector.Client.prototype.getMotorInfo = function(options) {
    const funcName = "getMotorInfo()";

    if (0 === this._token.length) {
        return Promise.reject(this._error("No valid token available.", funcName));
    }

    if ("object" !== typeof options) {
        return Promise.reject(this._error("Options is missing.", funcName));
    }

    if ("string" !== typeof options.sn) {
        return Promise.reject(this._error("Vehicle serial number is missing.", funcName));
    }

    return this._makeRequest({
        method: "GET",
        path: "/v3/motor_data/index_info?" + new URLSearchParams({ sn: options.sn }),
        headers: {
            "accept-language": this._acceptLanguage,
            "token": this._token,
            "user-agent": this._userAgent
        }
    });
};

/**
 * @typedef {Object} TireStatus
 * @property {boolean}  power_low               - Tire gauge battery low
 * @property {boolean}  pressure_low            - Tire pressure too low
 * @property {boolean}  pressure_high           - Tire pressure too high
 * @property {boolean}  temperature_low         - Tire temperature too low
 * @property {boolean}  temperature_high        - Tire temperature too high
 * @property {boolean}  leak                    - Tire leak detected
 * @property {boolean}  communication_failure   - Tire gauge communication failure
 * @property {boolean}  paired                  - Tire gauge paired
 * @property {boolean}  connected               - Tire gauge connected
 */

/**
 * @typedef {Promise} MotorDataV5
 * @property {niuCloudConnector.Client} client                            - Client
 * @property {Object}                   result                            - Response data
 * @property {number}                   result.isCharging                 - Is charging
 * @property {number}                   result.lockStatus                 - Lock status (observed: 1 when the vehicle is locked, while v3 reports 0)
 * @property {number}                   result.isAccOn                    - Is ACC (ignition) on or not
 * @property {string}                   result.isFortificationOn          - Is fortification on or not (string in v5, number in v3)
 * @property {boolean}                  result.isConnected                - Is connected or not
 * @property {Object}                   result.postion                    - Current position
 * @property {number}                   result.postion.lat                - Latitude in decimal degree (WGS 84)
 * @property {number}                   result.postion.lng                - Longitude in decimal degree (WGS 84)
 * @property {number}                   result.hdop                       - Horizontal dilution of precision
 * @property {number}                   result.time                       - Time in unix timestamp epoch format (13 digits)
 * @property {Object}                   result.batteries                  - Batteries
 * @property {CompartmentMotorData}     result.batteries.compartmentA     - Battery compartment A
 * @property {CompartmentMotorData}     [result.batteries.compartmentB]   - Battery compartment B
 * @property {CompartmentMotorData}     [result.batteries.compartmentC]   - Battery compartment C (vehicles with 3 batteries)
 * @property {string}                   result.leftTime                   - Left time
 * @property {number}                   result.estimatedMileage           - Estimated mileage in km
 * @property {number}                   result.estimatedMileageRatio      - ?
 * @property {number}                   result.newEstimatedMileageRatio   - ?
 * @property {number}                   result.gpsTimestamp               - GPS timestamp in unix timestamp epoch format (13 digits)
 * @property {number}                   result.infoTimestamp              - Info timestamp in unix timestamp epoch format (13 digits)
 * @property {number}                   result.nowSpeed                   - Current speed in km/h
 * @property {number}                   result.shakingValue               - ?
 * @property {number}                   result.locationType               - ?
 * @property {boolean}                  result.batteryDetail              - Battery detail
 * @property {string}                   result.battery_dynamic            - ?
 * @property {number}                   result.centreCtrlBattery          - Centre control battery
 * @property {number}                   result.ss_protocol_ver            - SS protocol version
 * @property {string}                   result.ss_online_sta              - SS online status
 * @property {number}                   result.gps                        - GPS signal strength
 * @property {number}                   result.gsm                        - GSM signal strength
 * @property {Object}                   result.lastTrack                  - Last track information
 * @property {number}                   result.lastTrack.ridingTime       - Riding time in s
 * @property {number}                   result.lastTrack.distance         - Distance in m
 * @property {number}                   result.lastTrack.time             - Timestamp in unix timestamp epoch format (13 digits)
 * @property {boolean}                  result.is_cushion_lock_on         - Is the seat (cushion) lock on
 * @property {boolean}                  result.is_tire_gauge_connected    - Is a tire gauge connected
 * @property {number}                   result.frontend_tire_gauge_value  - Front tire gauge value
 * @property {number}                   result.backend_tire_gauge_value   - Rear tire gauge value
 * @property {string}                   result.front_wheel_id             - Front tire gauge id
 * @property {TireStatus}               result.front_wheel_status         - Front tire status
 * @property {number}                   result.front_wheel_pressure       - Front tire pressure
 * @property {string}                   result.back_wheel_id              - Rear tire gauge id
 * @property {TireStatus}               result.back_wheel_status          - Rear tire status
 * @property {number}                   result.back_wheel_pressure        - Rear tire pressure
 * @property {boolean}                  result.battery_cang_lock          - Is the battery compartment lock on
 * @property {string}                   result.cycling_model              - Riding mode
 * @property {boolean}                  result.alarm_sound_status         - Alarm sound status
 * @property {string}                   result.charging_time              - Remaining charging time
 * @property {string}                   result.battery_range              - Battery range
 * @property {string}                   result.low_power_mode_value       - Low power mode
 * @property {string}                   result.head_light_status          - Head light status
 * @property {number}                   result.ecu_bt_status              - ECU bluetooth status
 * @property {Object}                   result.dash_cam_status            - Dash cam status
 * @property {number}                   result.dash_cam_status.sentry_switch - Dash cam sentry mode switch
 * @property {number}                   result.dash_cam_status.abnormal   - Dash cam abnormal state
 */

/**
 * Get motor info of vehicle, using the v5 API.
 * It contains all data of getMotorInfo() and additional data like tire
 * pressure, head light, charging time and dash cam status.
 * Note, some values differ from the v3 API (e.g. lockStatus).
 *
 * @param {Object}  options     - Options.
 * @param {string}  options.sn  - Vehicle serial number.
 *
 * @returns {MotorDataV5} Motor data.
 */
niuCloudConnector.Client.prototype.getMotorInfoV5 = function(options) {
    const funcName = "getMotorInfoV5()";

    if (0 === this._token.length) {
        return Promise.reject(this._error("No valid token available.", funcName));
    }

    if ((null === options) || ("object" !== typeof options)) {
        return Promise.reject(this._error("Options is missing.", funcName));
    }

    if ("string" !== typeof options.sn) {
        return Promise.reject(this._error("Vehicle serial number is missing.", funcName));
    }

    return this._makeRequest({
        method: "GET",
        path: "/v5/scooter/motor_data/index_info?" + new URLSearchParams({ sn: options.sn }),
        headers: {
            "accept-language": this._acceptLanguage,
            "token": this._token,
            "user-agent": this._userAgent
        }
    });
};

/**
 * @typedef {Promise} Tracks
 * @property {niuCloudConnector.Client} client                         - Client
 * @property {Object}                   result                         - Response data
 * @property {Object[]}                 result.items                   - Track items array
 * @property {number}                   result.items.id                - Identification number
 * @property {string}                   result.items.trackId           - Track identification number
 * @property {number}                   result.items.startTime         - Start time in unix timestamp epoch format (13 digits)
 * @property {number}                   result.items.endTime           - Stop time in unix timestamp epoch format (13 digits)
 * @property {number}                   result.items.distance          - Distance in m
 * @property {number}                   result.items.avespeed          - Average speed in km/h
 * @property {number}                   result.items.ridingtime        - Riding time in s
 * @property {string}                   result.items.type              - Type
 * @property {number}                   result.items.date              - Date in the format yyyymmdd
 * @property {Object}                   result.items.startPoint        - Start point
 * @property {string}                   result.items.startPoint.lng    - Longitude in decimal degree (WGS 84)
 * @property {string}                   result.items.startPoint.lat    - Latitude in decimal degree (WGS 84)
 * @property {Object}                   result.items.lastPoint         - Start point
 * @property {string}                   result.items.lastPoint.lng     - Longitude in decimal degree (WGS 84)
 * @property {string}                   result.items.lastPoint.lat     - Latitude in decimal degree (WGS 84)
 * @property {string}                   result.items.track_thumb       - URL to maps thumbnail
 * @property {number}                   result.items.power_consumption - Power consumption
 * @property {number}                   result.items.meet_count        - Meet count
 */

/**
 * Get recorded tracks.
 * 
 * @param {Object}  options             - Options.
 * @param {string}  options.sn          - Vehicle serial number.
 * @param {number}  options.index       - Start from this index.
 * @param {number}  options.pageSize    - Number of tracks.
 * 
 * @returns {Tracks} Tracks.
 */
niuCloudConnector.Client.prototype.getTracks = function(options) {
    const funcName = "getTracks()";

    if (0 === this._token.length) {
        return Promise.reject(this._error("No valid token available.", funcName));
    }

    if ("object" !== typeof options) {
        return Promise.reject(this._error("Options is missing.", funcName));
    }

    if ("string" !== typeof options.sn) {
        return Promise.reject(this._error("Vehicle serial number is missing.", funcName));
    }

    if ("number" !== typeof options.index) {
        return Promise.reject(this._error("Index is missing.", funcName));
    }

    if ("number" !== typeof options.pageSize) {
        return Promise.reject(this._error("Page size is missing.", funcName));
    }

    return this._makeRequest({
        method: "POST",
        path: "/v5/track/list/v2",
        headers: {
            "accept-language": this._acceptLanguage,
            "token": this._token,
            "user-agent": this._userAgent
        },
        data: {
            sn: options.sn,
            index: options.index.toString(),
            pagesize: options.pageSize
        }
    });
};

/**
 * @typedef {Promise} TrackImage
 * @property {niuCloudConnector.Client} client              - Client
 * @property {Object}                   result              - Track image
 * @property {string}                   result.contentType  - Image MIME type, e.g. "image/png"
 * @property {Buffer}                   result.data         - Image data
 */

/**
 * Detect the image MIME type by the file signature.
 *
 * @private
 *
 * @param {Buffer} data - Image data.
 *
 * @returns {?string} MIME type or null, if it is not a supported image.
 */
niuCloudConnector.Client.prototype._detectImageType = function(data) {
    if ((8 <= data.length) && ("89504e470d0a1a0a" === data.subarray(0, 8).toString("hex"))) {
        return "image/png";
    }

    if ((3 <= data.length) && ("ffd8ff" === data.subarray(0, 3).toString("hex"))) {
        return "image/jpeg";
    }

    if ((6 <= data.length) && (0 === data.subarray(0, 4).toString("latin1").indexOf("GIF8"))) {
        return "image/gif";
    }

    if ((12 <= data.length) &&
        ("RIFF" === data.subarray(0, 4).toString("latin1")) &&
        ("WEBP" === data.subarray(8, 12).toString("latin1"))) {
        return "image/webp";
    }

    return null;
};

/**
 * Get the map image of a track.
 * The image URL is the track_thumb of a track, see getTracks().
 * No session token is sent and only HTTPS URLs of NIU hosts are accepted,
 * also for redirects.
 *
 * @param {Object}  options     - Options.
 * @param {string}  options.url - Track image URL (track_thumb).
 *
 * @returns {TrackImage} Track image.
 */
niuCloudConnector.Client.prototype.getTrackImage = function(options) {
    const funcName      = "getTrackImage()";
    const maxRedirects  = 3;
    var _this           = this;
    var signal          = null;
    var networkError    = null;
    var download        = null;

    if ((null === options) || ("object" !== typeof options)) {
        return Promise.reject(this._error("Options is missing.", funcName));
    }

    if ("string" !== typeof options.url) {
        return Promise.reject(this._error("Track image URL is missing.", funcName));
    }

    /* One timeout for the whole download, including redirects. */
    signal = AbortSignal.timeout(this._requestTimeout);

    networkError = function(err) {
        if ((null !== err) && ("object" === typeof err) && ("TimeoutError" === err.name)) {
            return Promise.reject(_this._error("Request timeout.", funcName));
        }

        return Promise.reject(_this._error("Fetch error.", funcName));
    };

    download = function(url, redirects) {
        var parsed = null;

        try {
            parsed = new URL(url);
        } catch (err) {
            return Promise.reject(_this._error("Invalid track image URL.", funcName));
        }

        if (false === niuCloudConnector.isTrustedImageUrl(parsed)) {
            return Promise.reject(_this._error("Track image URL is not a NIU HTTPS URL.", funcName));
        }

        return fetch(parsed.href, {
            method: "GET",
            redirect: "manual",
            signal: signal
        }).then(function(res) {
            var location        = res.headers.get("location");
            var contentLength   = parseInt(res.headers.get("content-length"), 10);

            if ((300 <= res.status) && (400 > res.status) && (null !== location)) {

                if (maxRedirects <= redirects) {
                    return Promise.reject(_this._error("Too many redirects.", funcName));
                }

                return download(new URL(location, parsed).href, redirects + 1);
            }

            if (200 !== res.status) {
                return Promise.reject(_this._error("Bad request (HTTP " + res.status + ").", funcName));
            }

            if ((false === isNaN(contentLength)) && (niuCloudConnector.TrackImageMaxSize < contentLength)) {
                return Promise.reject(_this._error("Track image is too large.", funcName));
            }

            return res.arrayBuffer().then(function(buffer) {
                var data        = Buffer.from(buffer);
                var contentType = _this._detectImageType(data);

                if (niuCloudConnector.TrackImageMaxSize < data.length) {
                    return Promise.reject(_this._error("Track image is too large.", funcName));
                }

                if (null === contentType) {
                    return Promise.reject(_this._error("Response is not an image.", funcName));
                }

                return Promise.resolve({
                    client: _this,
                    result: {
                        contentType: contentType,
                        data: data
                    }
                });
            }, networkError);

        }, networkError);
    };

    return download(options.url, 0);
};

/* -------------------------------------------- */
/* --------- Motor Over The Air update -------- */
/* --------- /motorota                 -------- */
/* -------------------------------------------- */

/**
 * @typedef {Promise} FirmwareVersion
 * @property {niuCloudConnector.Client} client                 - Client
 * @property {Object}                   result                 - Response data
 * @property {string}                   result.nowVersion      - Current version
 * @property {string}                   result.version         - Current version
 * @property {string}                   result.hardVersion     - Current hard version
 * @property {number}                   result.ss_protocol_ver - ?
 * @property {string}                   result.byteSize        - Byte size
 * @property {number}                   result.date            - Date
 * @property {boolean}                  result.isSupportUpdate - Is the update mechanism supported?
 * @property {boolean}                  result.needUpdate      - Is update necessary?
 * @property {string}                   result.otaDescribe     - Over the air update description
 */

/**
 * Get firmware version.
 * 
 * @param {Object}  options             - Options.
 * @param {string}  options.sn          - Vehicle serial number.
 * 
 * @returns {FirmwareVersion} Firmware version.
 */
niuCloudConnector.Client.prototype.getFirmwareVersion = function(options) {
    const funcName = "getFirmwareVersion()";

    if (0 === this._token.length) {
        return Promise.reject(this._error("No valid token available.", funcName));
    }

    if ("object" !== typeof options) {
        return Promise.reject(this._error("Options is missing.", funcName));
    }

    if ("string" !== typeof options.sn) {
        return Promise.reject(this._error("Vehicle serial number is missing.", funcName));
    }

    return this._makeRequest({
        method: "POST",
        path: "/motorota/getfirmwareversion",
        headers: {
            "accept-language": this._acceptLanguage,
            "token": this._token,
            "user-agent": this._userAgent
        },
        form: {
            token: this._token,
            sn: options.sn
        }
    });
};

/**
 * @typedef {Promise} UpdateInfo
 * @property {niuCloudConnector.Client} client                   - Client
 * @property {Object}                   result                   - Response data
 * @property {number}                   result.csq               - ?
 * @property {string}                   result.centreCtrlBattery - Centre control battery
 * @property {number}                   result.date              - Current hard version
 */

/**
 * Get update information (e.g. centre control battery).
 * 
 * @param {Object}  options             - Options.
 * @param {string}  options.sn          - Vehicle serial number.
 * 
 * @returns {UpdateInfo} Update information.
 */
niuCloudConnector.Client.prototype.getUpdateInfo = function(options) {
    const funcName = "getUpdateInfo()";

    if (0 === this._token.length) {
        return Promise.reject(this._error("No valid token available.", funcName));
    }

    if ("object" !== typeof options) {
        return Promise.reject(this._error("Options is missing.", funcName));
    }

    if ("string" !== typeof options.sn) {
        return Promise.reject(this._error("Vehicle serial number is missing.", funcName));
    }

    return this._makeRequest({
        method: "POST",
        path: "/motorota/getupdateinfo",
        headers: {
            "accept-language": this._acceptLanguage,
            "token": this._token,
            "user-agent": this._userAgent
        },
        form: {
            token: this._token,
            sn: options.sn
        }
    });
};

/* -------------------------------------------- */
/* --------- Services                  -------- */
/* --------- /v5/service               -------- */
/* -------------------------------------------- */

/**
 * @typedef {Promise} SmartServiceStatus
 * @property {niuCloudConnector.Client} client                  - Client
 * @property {Object}                   result                  - Response data
 * @property {string}                   result.deadline         - End date of the smart service in the format yyyy-mm-dd
 * @property {number}                   result.remainingTime    - Remaining days of the smart service
 * @property {string}                   result.svip_deadline    - End date of the SVIP service (empty if none)
 * @property {string}                   result.vip_type         - VIP type (empty if none)
 */

/**
 * Get the status of the NIU smart service (cloud subscription) of a vehicle.
 *
 * @param {Object}  options     - Options.
 * @param {string}  options.sn  - Vehicle serial number.
 *
 * @returns {SmartServiceStatus} Smart service status.
 */
niuCloudConnector.Client.prototype.getSmartServiceStatus = function(options) {
    const funcName = "getSmartServiceStatus()";

    if (0 === this._token.length) {
        return Promise.reject(this._error("No valid token available.", funcName));
    }

    if ((null === options) || ("object" !== typeof options)) {
        return Promise.reject(this._error("Options is missing.", funcName));
    }

    if ("string" !== typeof options.sn) {
        return Promise.reject(this._error("Vehicle serial number is missing.", funcName));
    }

    return this._makeRequest({
        method: "GET",
        path: "/v5/service/smart_service/status?" + new URLSearchParams({ sn: options.sn }),
        headers: {
            "accept-language": this._acceptLanguage,
            "token": this._token,
            "user-agent": this._userAgent
        }
    });
};

/* -------------------------------------------- */
/* --------- Further v5 data          -------- */
/* -------------------------------------------- */

/**
 * Make a GET request with the vehicle serial number as query parameter.
 *
 * @private
 *
 * @param {Object}  options     - Options.
 * @param {string}  options.sn  - Vehicle serial number.
 * @param {string}  path        - Request path.
 * @param {string}  funcName    - Name of the calling function, used for errors.
 *
 * @returns {Promise} Requested data.
 */
niuCloudConnector.Client.prototype._getBySn = function(options, path, funcName) {

    if (0 === this._token.length) {
        return Promise.reject(this._error("No valid token available.", funcName));
    }

    if ((null === options) || ("object" !== typeof options)) {
        return Promise.reject(this._error("Options is missing.", funcName));
    }

    if ("string" !== typeof options.sn) {
        return Promise.reject(this._error("Vehicle serial number is missing.", funcName));
    }

    return this._makeRequest({
        method: "GET",
        path: path + "?" + new URLSearchParams({ sn: options.sn }),
        headers: {
            "accept-language": this._acceptLanguage,
            "token": this._token,
            "user-agent": this._userAgent
        }
    });
};

/**
 * @typedef {Promise} RideStat
 * @property {niuCloudConnector.Client} client                              - Client
 * @property {Object}                   result                              - Response data
 * @property {number|string}            result.mileage_this_week            - Mileage of this week in m
 * @property {number|string}            result.mileage_last_week            - Mileage of last week in m
 * @property {number|string}            result.mileage_total                - Total mileage in m
 * @property {string}                   result.rank_change_last_week        - Ranking change of last week
 * @property {number}                   result.rank_change_num_last_week    - Ranking change of last week (number)
 */

/**
 * Get the riding statistics of this and last week.
 * Note: the mileage values may be sent as number or as string.
 *
 * @param {Object}  options     - Options.
 * @param {string}  options.sn  - Vehicle serial number.
 *
 * @returns {RideStat} Riding statistics.
 */
niuCloudConnector.Client.prototype.getRideStat = function(options) {
    return this._getBySn(options, "/v5/car_condition/ride_stat", "getRideStat()");
};

/**
 * @typedef {Object} TireGauge
 * @property {string}       id          - Tire gauge id
 * @property {number}       lastupdate  - Last update in unix timestamp epoch format (13 digits)
 * @property {number}       pressure    - Tire pressure
 * @property {number}       temperature - Tire temperature
 * @property {TireStatus}   status      - Tire status
 */

/**
 * @typedef {Promise} TirePressure
 * @property {niuCloudConnector.Client} client                          - Client
 * @property {Object}                   result                          - Response data
 * @property {TireGauge}                result.front                    - Front tire
 * @property {TireGauge}                result.rear                     - Rear tire
 * @property {Object}                   result.setting                  - Alarm thresholds
 * @property {number}                   result.setting.pressure_high    - Max. tire pressure
 * @property {number}                   result.setting.pressure_low     - Min. tire pressure
 * @property {number}                   result.setting.temperature_high - Max. tire temperature
 * @property {number}                   result.setting.temperature_low  - Min. tire temperature
 */

/**
 * Get the real time tire pressure and temperature (vehicles with tire gauge).
 *
 * @param {Object}  options     - Options.
 * @param {string}  options.sn  - Vehicle serial number.
 *
 * @returns {TirePressure} Tire pressure.
 */
niuCloudConnector.Client.prototype.getTirePressure = function(options) {
    return this._getBySn(options, "/v5/tire_gauge/realtime", "getTirePressure()");
};

/**
 * @typedef {Promise} PowerStatus
 * @property {niuCloudConnector.Client} client          - Client
 * @property {Object}                   result          - Response data
 * @property {boolean}                  result.status   - Power status of the vehicle
 */

/**
 * Get the power status of the vehicle.
 *
 * @param {Object}  options     - Options.
 * @param {string}  options.sn  - Vehicle serial number.
 *
 * @returns {PowerStatus} Power status.
 */
niuCloudConnector.Client.prototype.getPowerStatus = function(options) {
    return this._getBySn(options, "/v5/scooter/get_scooter_power_status", "getPowerStatus()");
};

/**
 * @typedef {Object} BatteryHistoryItem
 * @property {string}   id              - Identification number
 * @property {string}   bms_id          - Battery management system identification number
 * @property {string}   sku             - Battery SKU
 * @property {string}   battery_type    - Battery type
 * @property {string}   product_time    - Production time
 * @property {number}   first_used_time - First usage in unix timestamp epoch format
 * @property {number}   end_used_time   - End of usage in unix timestamp epoch format
 */

/**
 * @typedef {Promise} BatteryHistory
 * @property {niuCloudConnector.Client} client                  - Client
 * @property {Object}                   result                  - Response data
 * @property {BatteryHistoryItem[]}     result.current_list     - Batteries currently used
 * @property {?BatteryHistoryItem[]}    result.history_list     - Batteries used before (may be null)
 */

/**
 * Get the current and former batteries of the vehicle.
 *
 * @param {Object}  options     - Options.
 * @param {string}  options.sn  - Vehicle serial number.
 *
 * @returns {BatteryHistory} Battery history.
 */
niuCloudConnector.Client.prototype.getBatteryHistory = function(options) {
    return this._getBySn(options, "/v5/service/battery/manage_battery_info", "getBatteryHistory()");
};

/**
 * @typedef {Promise} VehicleCondition
 * @property {niuCloudConnector.Client} client                  - Client
 * @property {Object}                   result                  - Response data
 * @property {Object[]}                 result.items            - Condition cards, as shown in the NIU app
 * @property {string}                   result.items.id         - Card id
 * @property {string}                   result.items.desc       - Card description
 * @property {*}                        result.items.datas      - Card data
 * @property {*}                        result.items.child_card - Sub cards
 * @property {boolean}                  result.items.support    - Card is supported by the vehicle
 */

/**
 * Get the vehicle condition (diagnosis cards, as shown in the NIU app).
 *
 * @param {Object}  options     - Options.
 * @param {string}  options.sn  - Vehicle serial number.
 *
 * @returns {VehicleCondition} Vehicle condition.
 */
niuCloudConnector.Client.prototype.getVehicleCondition = function(options) {
    return this._getBySn(options, "/v5/car_condition/info", "getVehicleCondition()");
};

/**
 * @typedef {Promise} UnreadMessages
 * @property {niuCloudConnector.Client} client                  - Client
 * @property {Object}                   result                  - Response data
 * @property {number}                   result.unReadCount      - Number of unread messages
 * @property {string}                   result.cardMsgTitle     - Title of the latest message
 * @property {string}                   result.cardMsgInfo      - Text of the latest message
 * @property {number}                   result.cardMsgType      - Type of the latest message
 * @property {number}                   result.cardMsgTime      - Time of the latest message in unix timestamp epoch format (13 digits)
 * @property {string}                   result.cardMsgNo        - Number of the latest message
 * @property {string}                   result.cardMsgStatus    - Status of the latest message
 * @property {boolean}                  result.isSentryMsg      - Latest message is a sentry (alarm) message
 * @property {boolean}                  result.canSetNoPush     - Push notifications can be disabled
 */

/**
 * Get the number of unread vehicle messages (e.g. alarms) and the latest message.
 *
 * @param {Object}  options     - Options.
 * @param {string}  options.sn  - Vehicle serial number.
 *
 * @returns {UnreadMessages} Unread messages.
 */
niuCloudConnector.Client.prototype.getUnreadMessages = function(options) {
    return this._getBySn(options, "/v5/niu_mesage/unread_info", "getUnreadMessages()");
};
