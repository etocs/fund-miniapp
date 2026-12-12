// pages/calculator/calculator.js
/**
 * 持仓计算器页
 */

const fundService = require('../../services/fund.js');
const storage = require('../../services/storage.js');
const util = require('../../utils/util.js');

const emptyResult = {
  marketValue: '--', costValue: '--', profit: '--', profitRate: '--', changeClass: '',
};

function positiveDecimal(value) {
  const text = String(value).trim();
  if (!/^(?:\d+\.?\d*|\.\d+)$/.test(text)) return 0;
  const number = Number(text);
  return Number.isFinite(number) && number > 0 ? number : 0;
}

Page({
  data: {
    fundCode: '', // 基金代码
    fundInfo: null, // 基金信息
    shares: '', // 持有份额
    cost: '', // 成本价
    ...emptyResult,
    currentNav: 0,
    navText: '--',
    navLabel: '当前净值',
    quoteTime: '',
    loading: true,
    errorText: '',
  },

  /**
   * 生命周期函数--监听页面加载
   */
  onLoad(options) {
    const { code } = options;
    if (!/^\d{6}$/.test(code || '')) {
      this.setData({ loading: false, errorText: '基金代码无效，请返回重新选择' });
      return;
    }
    this.setData({ fundCode: code });
    this.loadPosition(code);
    this.loadFundInfo(code);
  },

  /**
   * 加载基金信息
   */
  onRetry() {
    if (this.data.fundCode && !this.data.loading) this.loadFundInfo(this.data.fundCode);
  },

  async loadFundInfo(code) {
    this.setData({ loading: true, errorText: '' });
    try {
      const fundInfo = await fundService.getFundDetail(code);
      const estimate = positiveDecimal(fundInfo.valuation);
      const currentNav = estimate || positiveDecimal(fundInfo.nav);
      
      this.setData({
        fundInfo,
        currentNav,
        navLabel: estimate ? '参考估值' : '单位净值',
        navText: currentNav ? util.formatNumber(currentNav, 4) : '--',
        quoteTime: (estimate ? fundInfo.valuationTime : fundInfo.navDate) || '',
        loading: false,
      });

      // 如果已有持仓数据，重新计算
      if (this.data.shares && this.data.cost) {
        this.calculate();
      }
    } catch (err) {
      console.error('加载基金信息失败', err);
      this.setData({ loading: false, errorText: '暂时无法加载基金信息' });
    }
  },

  /**
   * 加载已保存的持仓
   */
  loadPosition(code) {
    // 从自选列表中获取持仓信息
    const favorite = storage.getFavoriteByCode(code);
    
    if (favorite && typeof favorite === 'object' && (favorite.shares || favorite.cost)) {
      this.setData({
        shares: String(favorite.shares || ''),
        cost: String(favorite.cost || ''),
      });
    }
  },

  /**
   * 输入持有份额
   */
  onSharesInput(e) {
    this.setData({ shares: e.detail.value });
    this.calculate();
  },

  /**
   * 输入成本价
   */
  onCostInput(e) {
    this.setData({ cost: e.detail.value });
    this.calculate();
  },

  /**
   * 计算收益
   */
  calculate() {
    const { shares, cost, currentNav } = this.data;
    
    const sharesNum = positiveDecimal(shares);
    const costNum = positiveDecimal(cost);
    if (!sharesNum || !costNum || !currentNav ||
        !Number.isFinite(sharesNum * costNum) ||
        !Number.isFinite(sharesNum * currentNav) ||
        !Number.isFinite((currentNav / costNum) * 100)) {
      this.setData({ ...emptyResult });
      return;
    }
    const result = fundService.calculateProfit(sharesNum, costNum, currentNav);
    this.setData({
      marketValue: result.marketValue,
      costValue: result.costValue,
      profit: result.profit,
      profitRate: util.formatPercent(result.profitRate, 2, true),
      changeClass: util.getChangeClass(result.profit),
    });
  },

  /**
   * 保存持仓
   */
  async onSave() {
    const { fundCode, fundInfo, shares, cost } = this.data;

    if (!shares || !cost) {
      util.showToast('请输入完整信息');
      return;
    }

    const sharesNum = positiveDecimal(shares);
    const costNum = positiveDecimal(cost);
    if (!sharesNum || !costNum || !Number.isFinite(sharesNum * costNum)) {
      util.showToast('请输入有效数字');
      return;
    }

    const saved = storage.isFavorite(fundCode)
      ? storage.updateHolding(fundCode, sharesNum, costNum)
      : storage.addFavorite({ fundcode: fundCode, name: fundInfo?.name || '',
          shares: sharesNum, cost: costNum });
    if (!saved) {
      util.showToast('保存失败，请检查本地存储');
      return;
    }
    util.showToast('保存成功');
    
    // 延迟返回
    setTimeout(() => {
      wx.navigateBack();
    }, 1000);
  },

  /**
   * 清空
   */
  onClear() {
    this.setData({
      shares: '',
      cost: '',
      ...emptyResult,
    });
  },

  /**
   * 删除持仓
   */
  async onDelete() {
    const confirm = await util.showModal('确定要删除持仓记录吗？');
    if (confirm) {
      // 删除持仓信息（将shares和cost设为0）
      if (!storage.updateHolding(this.data.fundCode, 0, 0)) {
        util.showToast('删除失败，请确认已保存持仓');
        return;
      }
      util.showToast('已删除');
      this.onClear();
    }
  },

});
