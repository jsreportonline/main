const axios = require('axios')

const server = 'https://jsreportonline-test.net'
const serverUrl = new URL(server)

// accounts perfX@perf.com created by createAccounts.js
const config = {
  from: parseInt(process.env.FROM || '1'),
  count: parseInt(process.env.COUNT || '12'),
  // number of parallel render requests per account
  concurrency: parseInt(process.env.CONCURRENCY || '2'),
  // number of sequential renders in each parallel lane
  iterations: parseInt(process.env.ITERATIONS || '10'),
  templateName: process.env.TEMPLATE || 'invoice-main',
  progressInterval: 5000,
  timeout: 5 * 60 * 1000
}

process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0'

const accounts = []

for (let i = config.from; i < config.from + config.count; i++) {
  const name = `perf${i}`

  accounts.push({
    name,
    url: `${serverUrl.protocol}//${name}.${serverUrl.host}`,
    authHeader: `Basic ${Buffer.from(`${name}@perf.com:password`).toString('base64')}`
  })
}

const results = []
let inFlight = 0

async function render (account) {
  const start = Date.now()
  inFlight++

  try {
    const res = await axios({
      url: `${account.url}/api/report`,
      method: 'POST',
      data: { template: { name: config.templateName } },
      headers: { Authorization: account.authHeader },
      responseType: 'arraybuffer',
      timeout: config.timeout
    })

    results.push({ account: account.name, ok: true, status: res.status, time: Date.now() - start, size: res.data.length })
  } catch (e) {
    const status = e.response ? e.response.status : null
    let message = e.message

    if (e.response?.data) {
      message = Buffer.from(e.response.data).toString('utf8').slice(0, 200)
    }

    results.push({ account: account.name, ok: false, status, time: Date.now() - start, error: status ? `${status}` : e.code || e.message })
    console.error(`[${account.name}] failed after ${Date.now() - start}ms: ${status || ''} ${message}`)
  } finally {
    inFlight--
  }
}

async function runLane (account) {
  for (let i = 0; i < config.iterations; i++) {
    await render(account)
  }
}

function percentile (sorted, p) {
  if (sorted.length === 0) {
    return 0
  }

  return sorted[Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1)]
}

function timeStats (items) {
  const times = items.map((r) => r.time).sort((a, b) => a - b)
  const sum = times.reduce((a, b) => a + b, 0)

  return {
    min: times[0] ?? 0,
    avg: times.length ? Math.round(sum / times.length) : 0,
    p50: percentile(times, 50),
    p90: percentile(times, 90),
    p95: percentile(times, 95),
    p99: percentile(times, 99),
    max: times[times.length - 1] ?? 0
  }
}

function printProgress (startTime, total) {
  const elapsed = (Date.now() - startTime) / 1000
  const ok = results.filter((r) => r.ok).length

  console.log(
    `[${elapsed.toFixed(0)}s] done ${results.length}/${total}, ok: ${ok}, errors: ${results.length - ok}, ` +
    `in flight: ${inFlight}, throughput: ${(results.length / elapsed).toFixed(2)} req/s`
  )
}

function printSummary (startTime) {
  const elapsed = (Date.now() - startTime) / 1000
  const ok = results.filter((r) => r.ok)
  const failed = results.filter((r) => !r.ok)

  console.log('\n===== summary =====')
  console.log(`template: ${config.templateName}, accounts: ${accounts.length}, concurrency per account: ${config.concurrency}, iterations per lane: ${config.iterations}`)
  console.log(`total time: ${elapsed.toFixed(1)}s`)
  console.log(`requests: ${results.length}, ok: ${ok.length}, errors: ${failed.length} (${((failed.length / results.length) * 100).toFixed(1)}%)`)
  console.log(`throughput: ${(results.length / elapsed).toFixed(2)} req/s (ok only: ${(ok.length / elapsed).toFixed(2)} req/s)`)

  if (ok.length) {
    const avgSize = Math.round(ok.reduce((a, r) => a + r.size, 0) / ok.length)
    console.log(`avg response size: ${(avgSize / 1024).toFixed(1)} kB`)
  }

  console.log('\nresponse times of successful requests (ms):')
  console.table([timeStats(ok)])

  if (failed.length) {
    const byError = {}

    // eslint-disable-next-line no-unused-vars
    for (const r of failed) {
      byError[r.error] = (byError[r.error] || 0) + 1
    }

    console.log('errors by type:')
    console.table(byError)
  }

  console.log('per account:')
  console.table(accounts.map((a) => {
    const accountResults = results.filter((r) => r.account === a.name)
    const accountOk = accountResults.filter((r) => r.ok)
    const stats = timeStats(accountOk)

    return {
      account: a.name,
      ok: accountOk.length,
      errors: accountResults.length - accountOk.length,
      avg: stats.avg,
      p95: stats.p95,
      max: stats.max
    }
  }))
}

async function run () {
  const total = accounts.length * config.concurrency * config.iterations

  console.log(
    `rendering ${config.templateName} on ${accounts.length} accounts (${accounts[0].name}..${accounts[accounts.length - 1].name}), ` +
    `${config.concurrency} parallel requests per account, ${config.iterations} iterations each, ${total} requests total`
  )

  const startTime = Date.now()
  const progressTimer = setInterval(() => printProgress(startTime, total), config.progressInterval)

  try {
    await Promise.all(accounts.flatMap((a) => new Array(config.concurrency).fill(0).map(() => runLane(a))))
  } finally {
    clearInterval(progressTimer)
  }

  printSummary(startTime)
}

run().catch((e) => {
  console.error(e)
  process.exit(1)
})
