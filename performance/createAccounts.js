const axios = require('axios')
const querystring = require('querystring')

const server = 'https://jsreportonline-test.net'
const serverUrl = new URL(server)

const config = {
  from: parseInt(process.env.FROM || '1'),
  count: parseInt(process.env.COUNT || '12'),
  delay: 5000
}

process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0'

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

async function createAccount (name) {
  const account = {
    username: `${name}@perf.com`,
    name,
    password: 'password',
    passwordConfirm: 'password',
    terms: 'on'
  }

  // register redirects to /sign both on success and on validation error,
  // so the result is verified with basic auth against the new tenant
  await axios({
    url: `${server}/register`,
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    data: querystring.stringify(account),
    maxRedirects: 0,
    validateStatus: (status) => status < 400
  })

  await axios({
    url: `${serverUrl.protocol}//${name}.${serverUrl.host}/odata/templates?$top=1`,
    headers: {
      Authorization: `Basic ${Buffer.from(`${account.username}:${account.password}`).toString('base64')}`
    }
  })
}

async function run () {
  for (let i = config.from; i < config.from + config.count; i++) {
    const name = `perf${i}`

    try {
      await createAccount(name)
      console.log(`${name}@perf.com created`)
    } catch (e) {
      console.error(`${name}@perf.com failed: ${e.response ? e.response.status : e.message}`)
    }

    if (i < config.from + config.count - 1) {
      await wait(config.delay)
    }
  }
}

run().catch((e) => {
  console.error(e)
  process.exit(1)
})
