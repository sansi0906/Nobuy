const theme = require('../../utils/theme.js');
// pages/profile/profile.js
const store = require('../../utils/storage.js');

// 现成的昵称：两字、念着松，不跟性别绑。原来按男女各给一套，
// 靠「小妮 / 小哥」分性别只是把刻板印象写进代码，还会让文案越写越像吆喝。
const PRESETS = ['清和', '月白', '松间', '归晚', '小满'];

Page(theme.mixin({
  data: {
    avatar: '',
    nickname: '',
    presets: PRESETS
  },

  onLoad() {
    const p = store.getProfile();
    this.setData({
      avatar: p.avatar || '',
      nickname: p.nickname || ''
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
    const fs = wx.getFileSystemManager();
    const applySaved = (savedFilePath) => {
      const prev = this.data.avatar;
      if (prev && prev !== savedFilePath) {
        this._pendingCleanup = this._pendingCleanup || [];
        this._pendingCleanup.push(prev);
      }
      this.setData({ avatar: savedFilePath });
    };
    const failed = () => {
      // 存不了就别把临时路径写进库：重启后它会变成裂图，宁可留在旧头像上
      wx.showToast({ title: '头像保存失败，稍后再试', icon: 'none' });
    };
    // copyFile 到 USER_DATA_PATH 是现在推荐的做法（saveFile 自 2.10 起已停止维护）；
    // 老基础库上 copyFile 可能不可用，退回去用 saveFile，两条路都不通才报错
    const m = String(tempPath).match(/\.([A-Za-z0-9]{1,5})$/);
    const ext = m ? m[1].toLowerCase() : 'png';
    const destPath = wx.env.USER_DATA_PATH + '/avatar-' + Date.now() + '.' + ext;
    const fallbackSaveFile = () => {
      if (typeof fs.saveFile !== 'function') { failed(); return; }
      fs.saveFile({
        tempFilePath: tempPath,
        success: (res) => applySaved(res.savedFilePath),
        fail: failed
      });
    };
    try {
      fs.copyFile({
        srcPath: tempPath,
        destPath,
        success: () => applySaved(destPath),
        fail: fallbackSaveFile
      });
    } catch (e) {
      fallbackSaveFile();
    }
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

  pickPreset(e) {
    this.setData({ nickname: e.currentTarget.dataset.name });
  },

  onSave() {
    if (this._saving) return;   // 600ms 后才退，这是第二下连点的窗口
    // 昵称可以留空：临案会显示「暂无昵称」，只换头像的用户不该被挡住
    const nickname = store.clipText((this.data.nickname || '').trim(), 20);
    this._saving = true;
    const saved = store.saveProfile({
      avatar: this.data.avatar,
      nickname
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
