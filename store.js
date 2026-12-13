/* 面粉统计 - 数据存储层
   当前实现：localStorage（浏览器 / 安卓 WebView 通用）。
   以后打包安卓 APK（Capacitor）或需要多设备同步时，
   只需替换本文件内部的读写实现，页面逻辑无需改动。
*/
(function (global) {
  'use strict';

  const KEY = 'flourStatistic.v1';

  function readDB() {
    try {
      const raw = global.localStorage.getItem(KEY);
      const db = raw ? JSON.parse(raw) : null;
      if (db && db.version === 1 && db.months) return db;
    } catch (e) {
      // 数据损坏时重新开始，避免页面崩溃
    }
    return { version: 1, months: {} };
  }

  function writeDB(db) {
    try {
      global.localStorage.setItem(KEY, JSON.stringify(db));
    } catch (e) {
      // 存储满等极端情况忽略
    }
  }

  global.Store = {
    /** 读取某月某天的记录，没有则返回 null */
    getDay: function (monthKey, day) {
      const db = readDB();
      const m = db.months[monthKey];
      return m && m.days ? (m.days[day] || null) : null;
    },

    /** 保存某月某天的记录 */
    setDay: function (monthKey, day, record) {
      const db = readDB();
      const m = db.months[monthKey] || (db.months[monthKey] = { days: {} });
      if (!m.days) m.days = {};
      m.days[day] = record;
      writeDB(db);
    },

    /** 清空某个月的数据 */
    clearMonth: function (monthKey) {
      const db = readDB();
      delete db.months[monthKey];
      writeDB(db);
    }
  };
})(window);
