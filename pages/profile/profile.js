const theme = require('../../utils/theme.js');
// pages/profile/profile.js
const store = require('../../utils/storage.js');

const PRESETS = {
  male:   ['省钱大王', '攒钱小哥', '极简先生', '不买主义', '理性下单人'],
  female: ['省钱小妮', '攒钱小能手', '极简少女', '不买主义', '抠门小当家'],
  other:  ['冷静消费者', '攒钱达人', '极简主义者', '不买闲人', '佛系攒钱人']
};

Page(theme.mixin({
  data: {
    avatar: '',
    nickname: '',
    gender: '',        // '' | 'male' | 'female' | 'other'
    presets: PRESETS.other,
    genders: [
      { key: 'male',   label: '男生' },
      { key: 'female', label: '女生' },
      { key: 'other',  label: '不设' }
    ]
  },

  onLoad() {
    const p = store.getProfile();
    this.setData({
      avatar: p.avatar || '',
      nickname: p.nickname || '',
      gender: p.gender || '',
      presets: PRESETS[p.gender] || PRESETS.other
    });
  },

  // 选微信头像（chooseAvatar 里本身就有「从相册选择」这一项）
  onChooseAvatar(e) {
    const tempPath = e.detail.avatarUrl;
    if (!tempPath) return;
    this.persistAvatar(tempPath);
  },

  // 临时路径会被清理，转存到本地持久目录。
  // 旧头像**不在这里删**：库里的 avatar 只有点了「保存」才更新，
  // 若选了头像就返回，库还指着旧文件，先删就会变成一张裂图。
  // 旧路径攒进 pendingCleanup，等保存成功、库里已经指向新图之后再清。
  persistAvatar(tempPath) {
    wx.getFileSystemManager().saveFile({
      tempFilePath: tempPath,
      success: (res) => {
        const prev = this.data.avatar;
        if (prev && prev !== res.savedFilePath) {
          this._pendingCleanup = this._pendingCleanup || [];
          this._pendingCleanup.push(prev);
        }
        this.setData({ avatar: res.savedFilePath });
      },
      fail: () => {
        // 存不了就别把临时路径写进库：重启后它会变成裂图，宁可留在旧头像上
        wx.showToast({ title: '头像保存失败，稍后再试', icon: 'none' });
      }
    });
  },

  // 只删我们自己转存过的、且已经没人指向的文件
  dropFile(path) {
    if (!path || path === this.data.avatar) return;
    try {
      wx.getFileSystemManager().unlink({ filePath: path, fail: () => {} });
    } catch (e) { /* 文件不存在就算了 */ }
  },

  onNicknameInput(e) {
    this.setData({ nickname: e.detail.value });
  },

  onClearNickname() {
    this.setData({ nickname: '' });
  },

  pickGender(e) {
    const g = e.currentTarget.dataset.g;
    this.setData({ gender: g, presets: PRESETS[g] || PRESETS.other });
  },

  pickPreset(e) {
    this.setData({ nickname: e.currentTarget.dataset.name });
  },

  onSave() {
    if (this._saving) return;   // 600ms 后才退，这是第二下连点的窗口
    // 昵称可以留空：庭前会显示「暂无昵称」，只换头像的用户不该被挡住
    const nickname = store.clipText((this.data.nickname || '').trim(), 20);
    this._saving = true;
    const saved = store.saveProfile({
      avatar: this.data.avatar,
      nickname,
      gender: this.data.gender
    });
    if (!saved) {
      this._saving = false;
      wx.showToast({ title: '保存失败，本地空间可能不足', icon: 'none' });
      return;
    }
    // 库里已经指向新头像，这时才把过程中换下的旧图清掉；
    // 之前没点保存就退出的那些，文件留着不删，宁可占几十 KB 也不能裂图
    (this._pendingCleanup || []).forEach(p => this.dropFile(p));
    this._pendingCleanup = [];
    wx.showToast({ title: '已保存', icon: 'success' });
    setTimeout(() => wx.navigateBack(), 600);
  }
}));
