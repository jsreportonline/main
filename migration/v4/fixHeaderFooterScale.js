// the new chromium prints the chrome-pdf native header and footer (headerTemplate, footerTemplate) 25% smaller than
// the old chromium of jsreportonline 3.x, the migration scales them back with a style added to the beginning of the templates
// it needs to run before deprecatedRecipesToChrome.js, the headers converted from phantom-pdf and wkhtmltopdf weren't printed
// by the old chromium and shouldn't be scaled
const MongoClient = require('mongodb').MongoClient
const winston = require('winston')
const createDefaultLoggerFormat = require('../createDefaultLoggerFormat')
const defaultLoggerFormatWithTimestamp = createDefaultLoggerFormat({ timestamp: true })

const connectionString = process.env.connectionString || 'mongodb://localhost:27017'
const database = process.env.databaseName || 'multitenant'
const rootDatabase = process.env.rootDatabaseName || 'multitenant-root'

const logger = winston.createLogger({
  format: defaultLoggerFormatWithTimestamp(),
  transports: [
    new winston.transports.Console({ level: 'info', format: winston.format.combine(winston.format.colorize(), defaultLoggerFormatWithTimestamp()) }),
    new winston.transports.File({ level: 'debug', filename: 'fixHeaderFooterScale.log', options: { flags: 'w' } })
  ]
})

// the scale applies only in the new chromium (field-sizing is supported since chrome 123), the old chromium of jsreportonline 3.x
// ignores it, so the migration can run before the 4.x deploy.
// #header and #footer are the chromium containers of the templates, scaling the html or a wrapper element breaks the layout,
// isolation keeps the elements with a negative z-index visible
const newChromiumCondition = '@supports (field-sizing: content)'
const scaleStyle = `<style>${newChromiumCondition} { #header, #footer { zoom: 1.3333; isolation: isolate; } }</style>\n`

async function migrate () {
  logger.info(`connecting to ${connectionString}, root db: ${rootDatabase}, db: ${database}`)

  const client = await MongoClient.connect(connectionString)
  const rootDb = client.db(rootDatabase)
  const db = client.db(database)

  const tenants = await rootDb.collection('tenants').find({}).project({ _id: 1, name: 1 }).toArray()

  let currentTenant
  let tCounter = 1
  let templatesMigrated = 0

  try {
    // eslint-disable-next-line no-unused-vars
    for (const t of tenants) {
      currentTenant = t.name

      if (tCounter++ % 100 === 0) {
        logger.info(`processing ${tCounter}/${tenants.length} tenants`)
      }

      const templates = await db.collection('templates').find({
        tenantId: currentTenant,
        recipe: 'chrome-pdf'
      }).project({ _id: 1, name: 1, 'chrome.headerTemplate': 1, 'chrome.footerTemplate': 1 }).toArray()

      // eslint-disable-next-line no-unused-vars
      for (const template of templates) {
        const $set = {}

        // eslint-disable-next-line no-unused-vars
        for (const prop of ['headerTemplate', 'footerTemplate']) {
          const value = template.chrome?.[prop]

          if (needsScale(value)) {
            $set[`chrome.${prop}`] = scaleStyle + value
          }
        }

        if (Object.keys($set).length === 0) {
          continue
        }

        logger.debug(`scaling header/footer of template ${template.name} (${template._id}) of tenant ${currentTenant}`)

        await db.collection('templates').updateOne({
          _id: template._id,
          tenantId: currentTenant
        }, {
          $set
        })

        templatesMigrated++
      }
    }
  } catch (e) {
    e.message = `Current tenant: ${currentTenant}, Error: ${e.message}`
    throw e
  }

  if (templatesMigrated > 0) {
    logger.info(`migrated templates with header/footer scale ${templatesMigrated}`)
  } else {
    logger.info('no templates to migrate!')
  }

  await client.close()
}

function needsScale (value) {
  // the already migrated templates contain the condition
  return typeof value === 'string' && value.trim() !== '' && !value.includes(newChromiumCondition)
}

logger.info('starting query..')

migrate().then(() => {
  logger.info('============================')
  logger.info('finished!')
}).catch((err) => {
  logger.error('Error while executing query:', err)
})
