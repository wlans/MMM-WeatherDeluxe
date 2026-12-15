/*
 * Compatibility shim for MagicMirror 2.32+.
 *
 * Newer MagicMirror no longer exposes the global `Class` (John Resig's simple
 * inheritance) or the browser-side `performWebRequest` helper that the old core
 * weather module provided. This module's providers are built on both, so this
 * file restores them, but only when the running MagicMirror lacks them.
 * Copied from MagicMirror 2.29 (js/class.js, modules/default/utils.js), MIT.
 */
(function () {
	if (typeof window.Class === "undefined") {
		(function () {
			let initializing = false;
			const fnTest = (/xyz/).test(function () {
				xyz;
			})
				? /\b_super\b/
				: /.*/;

			// The base Class implementation (does nothing)
			this.Class = function () {};

			// Create a new Class that inherits from this class
			Class.extend = function (prop) {
				let _super = this.prototype;

				/*
				 * Instantiate a base class (but only create the instance,
				 * don't run the init constructor)
				 */
				initializing = true;
				const prototype = new this();
				initializing = false;

				// Make a copy of all prototype properties, to prevent reference issues.
				for (const p in prototype) {
					prototype[p] = cloneObject(prototype[p]);
				}

				// Copy the properties over onto the new prototype
				for (const name in prop) {
					// Check if we're overwriting an existing function
					prototype[name]
						= typeof prop[name] === "function" && typeof _super[name] === "function" && fnTest.test(prop[name])
							? (function (name, fn) {
								return function () {
									const tmp = this._super;

									/*
									 * Add a new ._super() method that is the same method
									 * but on the super-class
									 */
									this._super = _super[name];

									/*
									 * The method only need to be bound temporarily, so we
									 * remove it when we're done executing
									 */
									const ret = fn.apply(this, arguments);
									this._super = tmp;

									return ret;
								};
							}(name, prop[name]))
							: prop[name];
				}

				/**
				 * The dummy class constructor
				 */
				function Class () {
					// All construction is actually done in the init method
					if (!initializing && this.init) {
						this.init.apply(this, arguments);
					}
				}

				// Populate our constructed prototype object
				Class.prototype = prototype;

				// Enforce the constructor to be what we expect
				Class.prototype.constructor = Class;

				// And make this class extendable
				Class.extend = arguments.callee;

				return Class;
			};
		}());

		/**
		 * Define the clone method for later use. Helper Method.
		 * @param {object} obj Object to be cloned
		 * @returns {object} the cloned object
		 */
		function cloneObject (obj) {
			if (obj === null || typeof obj !== "object") {
				return obj;
			}

			if (obj.constructor.name === "RegExp") {
				return new RegExp(obj);
			}

			const temp = obj.constructor(); // give temp the original obj's constructor
			for (const key in obj) {
				temp[key] = cloneObject(obj[key]);

				if (key === "lockStrings") {
					Log.log(key);
				}
			}

			return temp;
		}
	}

	if (typeof window.performWebRequest === "undefined") {
		/**
		 * A function to make HTTP requests via the server to avoid CORS-errors.
		 * @param {string} url the url to fetch from
		 * @param {string} type what contenttype to expect in the response, can be "json" or "xml"
		 * @param {boolean} useCorsProxy A flag to indicate
		 * @param {Array.<{name: string, value:string}>} requestHeaders the HTTP headers to send
		 * @param {Array.<string>} expectedResponseHeaders the expected HTTP headers to receive
		 * @returns {Promise} resolved when the fetch is done. The response headers is placed in a headers-property (provided the response does not already contain a headers-property).
		 */
		async function performWebRequest (url, type = "json", useCorsProxy = false, requestHeaders = undefined, expectedResponseHeaders = undefined) {
			const request = {};
			let requestUrl;
			if (useCorsProxy) {
				requestUrl = getCorsUrl(url, requestHeaders, expectedResponseHeaders);
			} else {
				requestUrl = url;
				request.headers = getHeadersToSend(requestHeaders);
			}
			const response = await fetch(requestUrl, request);
			const data = await response.text();

			if (type === "xml") {
				return new DOMParser().parseFromString(data, "text/html");
			} else {
				if (!data || !data.length > 0) return undefined;

				const dataResponse = JSON.parse(data);
				if (!dataResponse.headers) {
					dataResponse.headers = getHeadersFromResponse(expectedResponseHeaders, response);
				}
				return dataResponse;
			}
		}

		/**
		 * Gets a URL that will be used when calling the CORS-method on the server.
		 * @param {string} url the url to fetch from
		 * @param {Array.<{name: string, value:string}>} requestHeaders the HTTP headers to send
		 * @param {Array.<string>} expectedResponseHeaders the expected HTTP headers to receive
		 * @returns {string} to be used as URL when calling CORS-method on server.
		 */
		const getCorsUrl = function (url, requestHeaders, expectedResponseHeaders) {
			if (!url || url.length < 1) {
				throw new Error(`Invalid URL: ${url}`);
			} else {
				let corsUrl = `${location.protocol}//${location.host}/cors?`;

				const requestHeaderString = getRequestHeaderString(requestHeaders);
				if (requestHeaderString) corsUrl = `${corsUrl}sendheaders=${requestHeaderString}`;

				const expectedResponseHeadersString = getExpectedResponseHeadersString(expectedResponseHeaders);
				if (requestHeaderString && expectedResponseHeadersString) {
					corsUrl = `${corsUrl}&expectedheaders=${expectedResponseHeadersString}`;
				} else if (expectedResponseHeadersString) {
					corsUrl = `${corsUrl}expectedheaders=${expectedResponseHeadersString}`;
				}

				if (requestHeaderString || expectedResponseHeadersString) {
					return `${corsUrl}&url=${url}`;
				}
				return `${corsUrl}url=${url}`;
			}
		};

		/**
		 * Gets the part of the CORS URL that represents the HTTP headers to send.
		 * @param {Array.<{name: string, value:string}>} requestHeaders the HTTP headers to send
		 * @returns {string} to be used as request-headers component in CORS URL.
		 */
		const getRequestHeaderString = function (requestHeaders) {
			let requestHeaderString = "";
			if (requestHeaders) {
				for (const header of requestHeaders) {
					if (requestHeaderString.length === 0) {
						requestHeaderString = `${header.name}:${encodeURIComponent(header.value)}`;
					} else {
						requestHeaderString = `${requestHeaderString},${header.name}:${encodeURIComponent(header.value)}`;
					}
				}
				return requestHeaderString;
			}
			return undefined;
		};

		/**
		 * Gets headers and values to attach to the web request.
		 * @param {Array.<{name: string, value:string}>} requestHeaders the HTTP headers to send
		 * @returns {object} An object specifying name and value of the headers.
		 */
		const getHeadersToSend = (requestHeaders) => {
			const headersToSend = {};
			if (requestHeaders) {
				for (const header of requestHeaders) {
					headersToSend[header.name] = header.value;
				}
			}

			return headersToSend;
		};

		/**
		 * Gets the part of the CORS URL that represents the expected HTTP headers to receive.
		 * @param {Array.<string>} expectedResponseHeaders the expected HTTP headers to receive
		 * @returns {string} to be used as the expected HTTP-headers component in CORS URL.
		 */
		const getExpectedResponseHeadersString = function (expectedResponseHeaders) {
			let expectedResponseHeadersString = "";
			if (expectedResponseHeaders) {
				for (const header of expectedResponseHeaders) {
					if (expectedResponseHeadersString.length === 0) {
						expectedResponseHeadersString = `${header}`;
					} else {
						expectedResponseHeadersString = `${expectedResponseHeadersString},${header}`;
					}
				}
				return expectedResponseHeaders;
			}
			return undefined;
		};

		/**
		 * Gets the values for the expected headers from the response.
		 * @param {Array.<string>} expectedResponseHeaders the expected HTTP headers to receive
		 * @param {Response} response the HTTP response
		 * @returns {string} to be used as the expected HTTP-headers component in CORS URL.
		 */
		const getHeadersFromResponse = (expectedResponseHeaders, response) => {
			const responseHeaders = [];

			if (expectedResponseHeaders) {
				for (const header of expectedResponseHeaders) {
					const headerValue = response.headers.get(header);
					responseHeaders.push({ name: header, value: headerValue });
				}
			}

			return responseHeaders;
		};
		window.performWebRequest = performWebRequest;
	}
}());
