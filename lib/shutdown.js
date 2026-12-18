const { setTimeout } = require('timers/promises')

// docker sends SIGTERM when stopping the container, also on the host shutdown
module.exports = (reporter) => {
  // the delay keeps serving until the load balancer health check (2 x 5s) takes the server out,
  // delay + timeout need to fit into the main stop_grace_period 60s in docker-compose.yml
  const delay = parseInt(reporter.options.shutdownDelay || 15000)
  const timeout = parseInt(reporter.options.shutdownTimeout || 40000)

  process.on('SIGTERM', async () => {
    if (reporter.shuttingDown) {
      return
    }

    // the ping starts returning 503 and the load balancer stops sending new requests here
    reporter.shuttingDown = true
    reporter.logger.info(`SIGTERM received, shutting down in ${delay}ms`)

    try {
      // keep serving the new requests until the load balancer takes the server out
      await setTimeout(delay)

      try {
        // the other main servers stop delegating the tenants of this server, it refuses new connections after the server close below,
        // the docker workers close in reporter.close removes them too late, after the running requests are finished
        await reporter.documentStore.internalCollection('tenantWorkers').remove({
          ip: reporter.options.ip,
          stack: reporter.options.stack
        })
      } catch (e) {
        reporter.logger.error(`Error while trying to unset tenants of this server: ${e.message}`)
      }

      reporter.logger.info('Waiting for the running requests to finish')
      // close stops accepting new connections and calls back when the running requests are finished
      await Promise.race([
        new Promise((resolve) => reporter.express.server.close(() => resolve())),
        setTimeout(timeout)
      ])

      await reporter.close()
    } catch (e) {
      reporter.logger.error(`Error during shutdown: ${e.stack}`)
    }

    process.exit()
  })
}
