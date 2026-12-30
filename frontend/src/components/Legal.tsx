const REPO = 'https://github.com/SAAD-MOMIN-37/CandleCast'
const Out = ({ to, children }: { to: string; children: React.ReactNode }) => <a href={to} target="_blank" rel="noreferrer">{children}<span className="sr"> (opens in a new tab)</span></a>

/** What the site really does with data, and the terms it is offered on. Keep both in step with the code. */
export default function Legal({ page }: { page: 'privacy' | 'terms' }) {
  return (
    <main id="main" className="legal">
      <h1>{page === 'privacy' ? 'Privacy' : 'Terms of use'}</h1>
      <p className="legal-when">Last changed on 31 December 2026</p>
      {page === 'privacy' ? <>
        <p className="lede">CandleCast has no accounts, no adverts, no analytics and sets no cookies. What you do here stays in your browser.</p>
        <h2>What is kept in your browser</h2>
        <p>To remember your choices, the site saves these in your browser’s local storage: your watchlist, price alerts, practice trades, chart drawings, chart settings, the colour theme and the last company you opened. None of it is sent to us. To delete it, clear this site’s data in your browser’s settings.</p>
        <h2>Who sees your visit</h2>
        <ul>
          <li><b>Cloudflare</b> hosts the site. Like any host, it handles your IP address and browser details to deliver pages and stop attacks. See <Out to="https://www.cloudflare.com/privacypolicy/">Cloudflare’s privacy policy</Out>.</li>
          <li><b>Binance</b> supplies the live gold and crypto prices. Only when you open the Live page does your browser connect to Binance, which then sees your IP address. See <Out to="https://www.binance.com/en/about-legal/privacy-portal">Binance’s privacy page</Out>.</li>
        </ul>
        <p>Stock prices, fonts and charts all come from this site, so no other company is contacted.</p>
        <h2>Why there is no cookie banner</h2>
        <p>There are no cookies and no tracking. The saved items above are only there to do what you asked for.</p>
        <h2>Questions</h2>
        <p>CandleCast is run by Saad Momin in India. Ask anything by <Out to={`${REPO}/issues`}>opening an issue on GitHub</Out>. Issues are public, so leave out private details.</p>
      </> : <>
        <p className="lede">CandleCast is a free learning project. By using it you accept the points below.</p>
        <h2>Not financial advice</h2>
        <p>Nothing here is a recommendation to buy, sell or hold anything. The price ranges come from a statistical model. They are estimates, they are sometimes wrong, and past results do not promise future ones. The model cannot say whether a price will rise or fall. Speak to a licensed adviser before you put money at risk.</p>
        <h2>Prices can be late or wrong</h2>
        <p>Stock prices come from Yahoo Finance through OpenBB and are delayed. Live gold and crypto prices come from Binance. Check a price with your broker before you act on it.</p>
        <h2>Practice trades are pretend</h2>
        <p>The practice account uses made-up money. No order is ever sent anywhere, and nothing can be won or lost.</p>
        <h2>The code and other people’s work</h2>
        <p>The code is open source under the <Out to={`${REPO}/blob/main/LICENSE`}>MIT licence</Out>. That licence does not cover the price data, which belongs to its providers. Charts use Lightweight Charts by <Out to="https://www.tradingview.com/">TradingView</Out>. Company names and trademarks belong to their owners, who have no link to this site.</p>
        <h2>No guarantee</h2>
        <p>The site is offered as it is, and may change or stop at any time. As far as the law allows, its maker is not responsible for losses from using it. Nothing here removes rights that the law gives you.</p>
        <h2>Questions</h2>
        <p>CandleCast is run by Saad Momin in India. <Out to={`${REPO}/issues`}>Open an issue on GitHub</Out> to get in touch.</p>
      </>}
    </main>
  )
}
