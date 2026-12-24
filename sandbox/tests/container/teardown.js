const { compose } = require('./docker');

module.exports = async () => {
  compose('down', '--volumes');
};
