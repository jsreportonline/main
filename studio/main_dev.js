import Studio from 'jsreport-studio'
import BillingEditor from './BillingEditor.js'
import BillingButton from './BillingButton.js'
import ChangePasswordSettingsButton from './ChangePasswordSettingsButton'
import ChangeEmailSettingsButton from './ChangeEmailSettingsButton'
import AboutModal from './AboutModal'

Studio.addEditorComponent('billing', BillingEditor)

Studio.setAboutModal(AboutModal)

Studio.readyListeners.push(() => {
  const pendingModalsLaunch = []
  const creditsExceeded = Math.round(Studio.authentication.user.tenant.creditsUsed / 1000) > Studio.authentication.user.tenant.creditsAvailable

  const creditsExceededModal = () => Studio.openModal((props) => {
    const creditsAvailable = Studio.authentication.user.tenant.creditsAvailable
    const creditsUsed = Math.round(Studio.authentication.user.tenant.creditsUsed / 1000)

    return (
      <div>
        <p>
          The monthly prepaid credits in your account has been exceeded.
          Please upgrade your <a href='https://jsreport.net/buy/online' rel='noreferrer' target='_blank'>jsreportonline plan</a> to avoid service interruption.
        </p>
        <p>
          <b>
            Available:{' '}
            <span style={{ color: '#008000' }}>{creditsAvailable}</span>
          </b>
          <br />
          <b>
            Used:{' '}
            <span style={{ color: '#c7a620' }}>{creditsUsed}</span>
          </b>
          <br />
          <b>
            Excess:{' '}
            <span style={{ color: '#ff0000' }}>{`${creditsUsed - creditsAvailable} (${Math.floor(((creditsUsed - creditsAvailable) / creditsAvailable) * 100)}%)`}</span>
          </b>
        </p>
        <div className='button-bar'>
          <button className='button confirmation' onClick={() => props.close()}>ok</button>
        </div>
      </div>
    )
  })

  // interval for modal launching
  setInterval(() => {
    if (pendingModalsLaunch.length === 0 || Studio.isModalOpen()) {
      return
    }

    const toLaunch = pendingModalsLaunch.splice(0, 1)

    toLaunch[0]()
  }, 300)

  pendingModalsLaunch.push(() => Studio.openModal((props) => {
    return (
      <div>
        <h2>Test your templates before the jsreportonline v4 upgrade</h2>

        <p>jsreportonline will be upgraded to jsreport v4 at the end of Q1 2027.
          The upgrade brings the full set of jsreport v4 features.
          This test environment lets you check your templates before then.
        </p>

        <p>This is a separate environment with a copy of the production data from December 3, 2026. Changes you make here are not copied to production.
        </p>

        <h3>Removed recipes</h3>
        <p>v4 no longer supports the <code>phantom-pdf</code>, <code>electron-pdf</code> and <code>wkhtmltopdf</code> recipes.
          Templates using them were automatically switched to <code>chrome-pdf</code> here, and the same will happen in production during the upgrade.
          The migration only changes the recipe and doesn't adjust your template's layout or styles, so the output may look different than with the original recipe.
        </p>
        <p>If the output here looks fine, you don't need to do anything.</p>
        <p>If it needs adjustments, update the template in production at <a href='https://jsreportonline.net' rel='noreferrer' target='_blank'>https://jsreportonline.net</a> to use <code>chrome-pdf</code> before the upgrade.</p>

        <h3>Chromium update</h3>
        <p>v4 uses the latest Chromium, so templates that already use <code>chrome-pdf</code> may render slightly differently. Please check them as well.</p>

        <p>Questions or problems? Contact <a href='mailto:support@jsreport.net'>support@jsreport.net</a> and we'll work through it with you.</p>
      </div>
    )
  }))

  if (creditsExceeded) {
    pendingModalsLaunch.push(creditsExceededModal)
  }

  if (Studio.authentication.user.tenant.plan !== 'free' && Studio.authentication.user.tenant.payments && Studio.authentication.user.tenant.payments.customer.product.subscription.plannedCancelation) {
    pendingModalsLaunch.push(() => Studio.openModal((props) => {
      return (
        <div>
          <p style={{ color: 'red' }}>The subscription renewal failed because the bank rejected the payment!</p>
          <p>Please visit the billing and update the payment, otherwise the subscription will be switched to the limited plan on {Studio.authentication.user.tenant.payments.customer.product.subscription.plannedCancelation.toLocaleDateString()}</p>
        </div>
      )
    }))
  }
})

Studio.initializeListeners.push(async () => {
  Studio.authentication.user.tenant.billingHistory = Studio.authentication.user.tenant.billingHistory || []
  Studio.authentication.user.tenant.billingHistory.sort((a, b) => b.billedDate.getTime() - a.billedDate.getTime())

  Studio.addToolbarComponent(BillingButton, 'right')

  Studio.addToolbarComponent(() => (
    <div className='toolbar-button'>
      <a href='https://jsreport.net/learn/online-faq' rel='noreferrer' target='_blank' style={{ color: 'inherit', textDecoration: 'none' }}>
        <i className='fa fa-info-circle' /> FAQ
      </a>
    </div>
  ), 'settings')

  Studio.addToolbarComponent(() => (
    <div
      className='toolbar-button'
      onClick={() => Studio.openTab({ key: 'Billing', editorComponentKey: 'billing', title: 'Billing' })}
    >
      <i className='fa fa-usd' /> Billing
    </div>
  ), 'settings')

  Studio.addToolbarComponent(ChangePasswordSettingsButton, 'settings')

  Studio.addToolbarComponent(ChangeEmailSettingsButton, 'settings')
})
