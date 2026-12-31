import { Counter, Lines, Pad, left } from './Counter';

const nothing = () => {};

export function Sample() {
  return (
    <>
      <div className="signs" aria-hidden="true" inert>
        <div className="sign title">
          <p className="signs-title">Enter PIN</p>
          <p className="lead">
            Demo PINs: real <b>258013</b>, fake <b>111111</b>
          </p>
          <span className="text">Back to home</span>
        </div>
        <div className="sign plate">
          <Counter value="25801" />
          <Lines lines={['1,000,000 boxes', ...left]} at={0} />
          <Pad onDigit={nothing} onClear={nothing} onBack={nothing} />
        </div>
      </div>
      <div className="book" data-shown aria-hidden="true" inert>
        <div className="leaf">
          <div className="inside">
            <div className="tabs">
              <button type="button" tabIndex={-1} aria-current="page">
                Home
              </button>
              <button type="button" tabIndex={-1}>
                Activity
              </button>
              <button type="button" tabIndex={-1}>
                Proof of funds
              </button>
              <button type="button" tabIndex={-1}>
                Settings
              </button>
            </div>
            <div className="page">
              <div className="sheet money">
                <h1 className="only">Balance</h1>
                <p className="sum" style={{ fontSize: 100 }}>
                  $1,234,567,890
                </p>
                <div className="do">
                  <span className="btn felt">
                    <span>Send</span>
                  </span>
                  <span className="btn line">
                    <span>Add</span>
                  </span>
                  <span className="btn line">
                    <span>Receive</span>
                  </span>
                  <span className="btn line">
                    <span>Withdraw</span>
                  </span>
                </div>
                <h2>Protection</h2>
                <ul className="rows">
                  <li>
                    <button type="button" tabIndex={-1}>
                      <span>Second fake PIN</span>
                      <small>$48 in decoy account</small>
                    </button>
                  </li>
                </ul>
                <div className="act">
                  <h2>Recent activity</h2>
                  <span className="text">View all</span>
                </div>
                <ul className="log">
                  {['Nina', 'Deposit', 'Paid from connected wallet', 'Office rent'].map((x) => (
                    <li key={x}>
                      <span>
                        {x}
                        <small>Yesterday, 17:00. Outside this account 12 Dec</small>
                      </span>
                      <b>+$2,345,678.90</b>
                    </li>
                  ))}
                </ul>
                <p className="notice">
                  Your decoy account is empty. A small balance makes it more believable.
                </p>
                <span className="text">Receive $250 from Nina. Skip 24 hours</span>
                <h1>Send</h1>
              </div>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
