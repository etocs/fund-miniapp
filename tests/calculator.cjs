const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

let page, toast, navigated = false;
global.Page = value => { page = value; };
global.wx = {
  showToast(options) { toast = options.title; },
  navigateBack() { navigated = true; },
  showModal(options) { options.success({ confirm: true }); },
};
const fund = require('../services/fund.js');
const storage = require('../services/storage.js');
storage.getFavoriteByCode = () => null;
storage.isFavorite = () => true;
storage.updateHolding = () => false;
fund.getFundDetail = async () => ({ valuation: '--', nav: '1.1000', navDate: '2024-01-01' });
require('../pages/calculator/calculator.js');
page.setData = patch => Object.assign(page.data, patch);

async function test() {
  page.onLoad({});
  assert.equal(page.data.loading, false);
  assert.ok(page.data.errorText);
  page.onLoad({ code: '000001' });
  await Promise.resolve();
  assert.equal(page.data.navText, '1.1000');
  page.onSharesInput({ detail: { value: '100' } });
  page.onCostInput({ detail: { value: '1' } });
  assert.equal(page.data.profit, '10.00');
  assert.equal(page.data.costValue, '100.00');
  assert.equal(page.data.profitRate, '+10.00%');
  await page.onSave();
  assert.match(toast, /保存失败/);
  assert.equal(navigated, false);
  await page.onDelete();
  assert.match(toast, /删除失败/);
  assert.equal(page.data.shares, '100');
  for (const value of ['0', '.', '1xyz', '-1', 'Infinity', '']) {
    page.onCostInput({ detail: { value } });
    assert.equal(page.data.profit, '--');
  }
  const markup = fs.readFileSync(path.join(__dirname, '../pages/calculator/calculator.wxml'), 'utf8');
  assert.doesNotMatch(markup, /\{\{\s*\w+\(/);
  console.log('Calculator checks passed');
}
test().catch(error => { console.error(error); process.exitCode = 1; });
