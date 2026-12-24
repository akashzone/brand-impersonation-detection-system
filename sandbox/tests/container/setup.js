const { compose } = require('./docker');

module.exports = async () => {
  compose('up', '-d', '--build', '--wait');
};
