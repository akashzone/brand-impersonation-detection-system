const net = require('node:net');
const { createDestinationCheck } = require('./destination');
const { createProxy } = require('./proxy');

const PROXY_PORT = 8080;
const ENTRANCE_PORT = 8090;
const SANDBOX = { host: 'sandbox', port: 3000 };

const findAddress = createDestinationCheck({ testHosts: process.env.TEST_HOSTS || null });
createProxy({ findAddress, log: (line) => console.log(line) }).listen(PROXY_PORT);

// The sandbox has no network of its own that the worker could reach, so this
// container passes the worker's requests on to it, and to nothing else.
net
  .createServer((client) => {
    const sandbox = net.connect(SANDBOX);
    const close = () => {
      client.destroy();
      sandbox.destroy();
    };
    client.on('error', close);
    sandbox.on('error', close);
    client.pipe(sandbox).pipe(client);
  })
  .listen(ENTRANCE_PORT);
