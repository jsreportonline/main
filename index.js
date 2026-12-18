require('./lib/init')().then((reporter) => {
  require('./lib/shutdown')(reporter)
}).catch((e) => {
  console.log(e.stack)
  process.exit(1)
})
