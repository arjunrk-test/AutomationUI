// @ts-check
const types = require('./types.js');
const loader = require('./pdfLoader.js');
const alignment = require('./pageAlignment.js');
const text = require('./textCompare.js');
const visual = require('./visualCompare.js');
const structure = require('./structureCompare.js');
const metadata = require('./metadataCompare.js');

module.exports = {
  ...types,
  ...loader,
  ...alignment,
  ...text,
  ...visual,
  ...structure,
  ...metadata,
};
