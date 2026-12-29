// Opera Wang, 2010/1/15
// MPL 2.0
// debug utils
// Changes for TB 78+ (c) by Klaus Buecher/opto 2020-2021

"use strict";

//var EXPORTED_SYMBOLS = ["ExpressionSearchLog"];

export var ExpressionSearchLog = {
  verbose: false,
  setVerbose: function (verbose) {
    this.verbose = verbose;
  },

  // 2026-12-29 - every line starts with the same words, so the error console can be filtered on them
  prefix: "Expression Search:",

  info: function (...msg) {
    if (!this.verbose) return;
    console.info(this.prefix, ...msg);
  },

  log: function (...msg) {
    if (!this.verbose) return;
    console.log(this.prefix, ...msg);
  },

  logException: function (e) {
    console.error(this.prefix, e);
  },
};
