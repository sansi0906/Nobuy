const theme = require('../../utils/theme.js');
// pages/add/add.js
const store = require('../../utils/storage.js');

Page(theme.mixin({
  data: {
    name: '',
    price: '',
    qty: 1,
    remark: '',
    durations: store.DURATIONS,
    selected: 1,
    categories: [],
    category: store.getFallback(),
    dirty: false
  },

  onLoad() {
    const p = store.getProfile();
    const categories = store.getCategories();
    const fallback = store.getFallback();
    // defaultDuration 来自存档（可能是旧版或手改过的备份），
    // 越界时不能让 selected 指到不存在的档位——onSave 里 durations[selected] 会 undefined
    const saved = Number(p.defaultDuration);
    const selected = isFinite(saved) && saved >= 0 && saved < store.DURATIONS.length ? saved : 1;
    // 默认分类就是兜底桶。个别老备份里分类表可能没有它（那台机器上改过名），
    // 这时把桶名补进可选列表里显示，别悄悄换成第一个分类——那是替用户选了个他没选的分类
    const pills = categories.indexOf(fallback) >= 0 || categories.length >= store.MAX_CATEGORIES
      ? categories
      : categories.concat([fallback]);
    this.setData({
      selected,
      categories: pills,
      category: fallback
    });
  },

  onNameInput(e) { this.setData({ name: e.detail.value, dirty: true }); },
  onPriceInput(e) {
    const clean = store.cleanPriceInput(e.detail.value);
    this.setData({ price: clean, dirty: true });
    return clean;
  },
  onRemarkInput(e) { this.setData({ remark: e.detail.value, dirty: true }); },
  minusQty() {
    const q = store.sanitizeQty(this.data.qty - 1);
    if (q === this.data.qty) return;
    this.setData({ qty: q, dirty: true });
  },
  plusQty() {
    if (this.data.qty >= store.MAX_QTY) {
      wx.showToast({ title: '一次最多 ' + store.MAX_QTY + ' 件', icon: 'none' });
      return;
    }
    this.setData({ qty: store.sanitizeQty(this.data.qty + 1), dirty: true });
  },
  pickDuration(e) { this.setData({ selected: Number(e.currentTarget.id), dirty: true }); },

  pickCategory(e) {
    this.setData({ category: e.currentTarget.dataset.name, dirty: true });
  },

  // 新建分类
  newCategory() {
    if (this.data.categories.length >= store.MAX_CATEGORIES) {
      wx.showToast({ title: '分类最多 ' + store.MAX_CATEGORIES + ' 个', icon: 'none' });
      return;
    }
    wx.showModal({
      title: '新建分类',
      editable: true,
      placeholderText: '最多 ' + store.MAX_CATEGORY_NAME + ' 个字',
      success: (res) => {
        if (!res.confirm) return;
        // 超长直接说，不静默截断：原来输入「数码配件周边」会悄悄存成「数码配件周边」前 6 个字，
        // 用户以为没保存成功，回头再输一遍，最后两个分类名长得一模一样
        const raw = String(res.content || '').trim();
        if (store.textLength(raw) > store.MAX_CATEGORY_NAME) {
          wx.showToast({ title: '分类名最多 ' + store.MAX_CATEGORY_NAME + ' 个字', icon: 'none' });
          return;
        }
        const r = store.addCategory(res.content);
        if (!r.ok) {
          const msg = r.reason === 'exists' ? '已经有这个分类了'
            : r.reason === 'full' ? '分类数量到上限了'
            : '分类名不能为空';
          wx.showToast({ title: msg, icon: 'none' });
          return;
        }
        this.setData({ categories: store.getCategories(), category: r.name, dirty: true });
      }
    });
  },

  // 分类「管理」：先选一个分类，再决定改名还是删除
  manageAll() {
    const list = this.data.categories;
    wx.showActionSheet({
      itemList: list.map((n, i) => n + (n === store.getFallback() ? '（只能改名）' : '')),
      success: (res) => {
        const name = list[res.tapIndex];
        if (!name) return;
        this.manageCategory({ currentTarget: { dataset: { name } } });
      }
    });
  },

  // 长按分类：重命名 / 删除
  manageCategory(e) {
    const name = e.currentTarget.dataset.name;
    const isFallback = name === store.getFallback();
    wx.showActionSheet({
      itemList: isFallback ? ['重命名'] : ['重命名', '删除'],
      success: (res) => {
        if (res.tapIndex === 0) this.renameCategory(name);
        else if (res.tapIndex === 1) this.confirmDeleteCategory(name);
      }
    });
  },

  renameCategory(name) {
    wx.showModal({
      title: '重命名「' + name + '」',
      editable: true,
      placeholderText: '留空或取消则不修改',
      success: (res) => {
        if (!res.confirm) return;
        const input = String(res.content || '').trim();
        if (!input) return;   // 没输入就当作没改
        if (store.textLength(input) > store.MAX_CATEGORY_NAME) {
          wx.showToast({ title: '分类名最多 ' + store.MAX_CATEGORY_NAME + ' 个字', icon: 'none' });
          return;
        }
        const r = store.renameCategory(name, input);
        if (!r.ok) {
          const msg = r.reason === 'exists' ? '已经有这个分类了' : '分类名不能为空';
          wx.showToast({ title: msg, icon: 'none' });
          return;
        }
        this.setData({
          categories: store.getCategories(),
          category: this.data.category === name ? r.name : this.data.category
        });
        wx.showToast({ title: '已重命名', icon: 'none' });
      }
    });
  },

  confirmDeleteCategory(name) {
    const count = store.countByCategory(name);
    const content = count > 0
      ? '该分类下有 ' + count + ' 条记录，删除后会归入「' + store.getFallback() + '」'
      : '删除后不能恢复';
    wx.showModal({
      title: '删除「' + name + '」？',
      content,
      confirmText: '删除',
      confirmColor: theme.dangerText(),
      success: (res) => {
        if (!res.confirm) return;
        const r = store.deleteCategory(name);
        if (!r.ok) {
          wx.showToast({ title: '这个分类不能删除', icon: 'none' });
          return;
        }
        this.setData({
          categories: store.getCategories(),
          category: this.data.category === name ? store.getFallback() : this.data.category
        });
        wx.showToast({ title: '已删除', icon: 'none' });
      }
    });
  },

  onCancel() {
    // 已经记下、只等 600ms 退回的这段，不该再问「放弃这次记录？」——
    // 文案会跟事实相反，人也以为自己没保存成功
    if (this._saved || !this.data.dirty) { wx.navigateBack(); return; }
    wx.showModal({
      title: '放弃这次记录？', content: '已填的内容不会被保存',
      confirmText: '放弃', cancelText: '继续编辑',
      success: (res) => { if (res.confirm) wx.navigateBack(); }
    });
  },

  onSave() {
    // 写库成功后 600ms 才返回上一页，这段时间按钮还亮着，连点两下会记成两条一样的。
    // 闸门放在校验之后：校验没过只是提示，不该把用户锁在「保存中」。
    if (this._saving) return;
    const name = (this.data.name || '').trim();
    if (!name) { wx.showToast({ title: '先写个名字吧', icon: 'none' }); return; }
    // 按「字」算长度：emoji 也算一个字，避免把代理对切成半个字
    if (store.textLength(name) > 30) { wx.showToast({ title: '名字别超过 30 字', icon: 'none' }); return; }
    const remark = store.clipText((this.data.remark || '').trim(), 100);
    const price = store.sanitizePrice(this.data.price);
    const qty = store.sanitizeQty(this.data.qty);
    // 双保险：onLoad 已把 selected 夹回合法范围，这里再兜一次，
    // 免得哪天有人绕过 onLoad 改 data.selected 就把保存搞崩
    const duration = this.data.durations[this.data.selected]
      || this.data.durations[1] || { hours: 72 };
    const hours = duration.hours;
    const now = Date.now();

    this._saving = true;
    const ok = store.add({
      id: store.createId(),
      name: store.clipText(name, 30),
      price: price > 0 ? price : 0,
      qty,
      remark,
      category: this.data.category || store.getFallback(),
      state: 'cooling',
      createTime: now,
      endTime: now + hours * 3600000
    });

    if (!ok) {
      this._saving = false;   // 写失败放开闸门，让人能再试一次
      wx.showToast({ title: '保存失败，手机本地空间可能不足', icon: 'none' });
      return;
    }

    wx.showToast({ title: '已记下，冷静一下再决定', icon: 'none' });
    // 记住这一档，下次进来默认停在这里。
    // 只记索引不记小时数：档位表以后怎么调，老值都能对上；
    // onLoad 里已经夹过范围，这里不会把越界值写进去。
    store.saveProfile({ defaultDuration: this.data.selected });
    this._saved = true;   // 从此这页只剩「退回去」这一件事，onCancel 不必再问
    setTimeout(() => wx.navigateBack(), 600);
  }
}));
