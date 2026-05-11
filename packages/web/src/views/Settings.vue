<script setup lang="ts">
import { ref, reactive } from 'vue';
import { ElMessage } from 'element-plus';

const settings = reactive({
  sync: {
    autoSync: false,
    interval: 30,
    conflictStrategy: 'last_write_wins',
  },
  encryption: {
    enabled: false,
    showKey: false,
    key: '',
  },
  storage: {
    type: 'sqlite',
    dataDir: './data',
  },
});

const conflictOptions = [
  { value: 'last_write_wins', label: '最后写入胜出（推荐）', desc: '时间戳较新的版本优先' },
  { value: 'first_write_wins', label: '先写入优先', desc: '保护最早创建的版本' },
  { value: 'manual', label: '手动解决', desc: '每次冲突均需人工干预' },
];

function generateKey() {
  const arr = new Uint8Array(32);
  crypto.getRandomValues(arr);
  settings.encryption.key = Array.from(arr).map(b => b.toString(16).padStart(2, '0')).join('');
  ElMessage.success('已生成新加密密钥，请妥善保存');
}

function saveSettings() {
  // 保存到 localStorage（演示用，生产环境应调用 API）
  localStorage.setItem('ppot_settings', JSON.stringify(settings));
  ElMessage.success('设置已保存');
}

// 加载已保存设置
const saved = localStorage.getItem('ppot_settings');
if (saved) {
  try {
    const parsed = JSON.parse(saved);
    Object.assign(settings.sync, parsed.sync);
    Object.assign(settings.encryption, parsed.encryption);
    Object.assign(settings.storage, parsed.storage);
  } catch {
    // ignore
  }
}
</script>

<template>
  <div class="page-wrapper">
    <div class="page-header">
      <div>
        <h1 class="page-title">系统设置</h1>
        <p class="page-subtitle">配置同步、加密和存储选项</p>
      </div>
      <el-button type="primary" class="btn-primary" @click="saveSettings">
        <el-icon><Check /></el-icon> 保存设置
      </el-button>
    </div>

    <div class="settings-content">
      <!-- 同步配置 -->
      <el-card class="settings-card">
        <template #header>
          <div class="card-header">
            <el-icon><Refresh /></el-icon>
            <span>同步配置</span>
          </div>
        </template>
        <el-form label-width="160px" label-position="left">
          <el-form-item label="自动同步">
            <el-switch v-model="settings.sync.autoSync" />
            <span class="hint">开启后按设定间隔自动与服务器同步</span>
          </el-form-item>
          <el-form-item label="同步间隔（秒）">
            <el-slider
              v-model="settings.sync.interval"
              :min="10"
              :max="300"
              :step="10"
              :marks="{ 10: '10s', 60: '60s', 180: '3min', 300: '5min' }"
              style="width: 320px"
              :disabled="!settings.sync.autoSync"
            />
          </el-form-item>
          <el-form-item label="冲突解决策略">
            <div class="conflict-options">
              <div
                v-for="opt in conflictOptions"
                :key="opt.value"
                class="conflict-option"
                :class="{ active: settings.sync.conflictStrategy === opt.value }"
                @click="settings.sync.conflictStrategy = opt.value"
              >
                <div class="opt-radio">
                  <div class="opt-dot" v-if="settings.sync.conflictStrategy === opt.value"></div>
                </div>
                <div class="opt-content">
                  <div class="opt-label">{{ opt.label }}</div>
                  <div class="opt-desc">{{ opt.desc }}</div>
                </div>
              </div>
            </div>
          </el-form-item>
        </el-form>
      </el-card>

      <!-- 加密配置 -->
      <el-card class="settings-card">
        <template #header>
          <div class="card-header">
            <el-icon><Lock /></el-icon>
            <span>加密配置</span>
          </div>
        </template>
        <el-form label-width="160px" label-position="left">
          <el-form-item label="开启加密存储">
            <el-switch v-model="settings.encryption.enabled" />
            <span class="hint">使用 AES-256-GCM 加密数据内容</span>
          </el-form-item>
          <el-form-item label="加密密钥" v-if="settings.encryption.enabled">
            <div style="display: flex; gap: 8px; width: 100%">
              <el-input
                v-model="settings.encryption.key"
                :type="settings.encryption.showKey ? 'text' : 'password'"
                placeholder="32 字节 hex 格式密钥（64个字符）"
                style="flex: 1; font-family: monospace"
              />
              <el-button @click="settings.encryption.showKey = !settings.encryption.showKey">
                {{ settings.encryption.showKey ? '隐藏' : '显示' }}
              </el-button>
              <el-button type="primary" class="btn-primary" @click="generateKey">生成</el-button>
            </div>
            <div class="key-warning">
              ⚠️ 密钥丢失后无法恢复加密数据，请务必备份
            </div>
          </el-form-item>
        </el-form>
      </el-card>

      <!-- 存储配置 -->
      <el-card class="settings-card">
        <template #header>
          <div class="card-header">
            <el-icon><DataLine /></el-icon>
            <span>存储配置</span>
          </div>
        </template>
        <el-form label-width="160px" label-position="left">
          <el-form-item label="存储类型">
            <el-radio-group v-model="settings.storage.type">
              <el-radio value="sqlite">SQLite（推荐）</el-radio>
              <el-radio value="local_file">本地文件</el-radio>
            </el-radio-group>
          </el-form-item>
          <el-form-item label="数据目录">
            <el-input v-model="settings.storage.dataDir" placeholder="./data" style="width: 320px" />
          </el-form-item>
        </el-form>
      </el-card>

      <!-- 关于 -->
      <el-card class="settings-card">
        <template #header>
          <div class="card-header">
            <el-icon><InfoFilled /></el-icon>
            <span>关于 PPOT</span>
          </div>
        </template>
        <div class="about-content">
          <div class="about-logo">P</div>
          <h3>PPOT - Personal Platform One Transfer</h3>
          <p>轻量化、插件化的多设备数据统一同步托管系统</p>
          <div class="tech-badges">
            <el-tag v-for="tech in ['Vue 3', 'TypeScript', 'Fastify', 'SQLite', 'AES-256-GCM', 'WebSocket', 'pnpm Monorepo']" :key="tech" type="info" size="small" style="margin: 4px">{{ tech }}</el-tag>
          </div>
          <p style="color: var(--ppot-text-secondary); font-size: 13px; margin-top: 16px">
            版本 0.1.0 · MIT License · <a href="https://github.com" target="_blank" style="color: var(--ppot-accent-light)">GitHub</a>
          </p>
        </div>
      </el-card>
    </div>
  </div>
</template>

<style scoped>
.page-wrapper { padding: 24px; max-width: 900px; }
.page-header { display: flex; align-items: flex-start; justify-content: space-between; margin-bottom: 24px; }
.page-title { margin: 0; font-size: 24px; font-weight: 700; color: var(--ppot-text-primary); }
.page-subtitle { margin: 4px 0 0; color: var(--ppot-text-secondary); font-size: 13px; }

.settings-content { display: flex; flex-direction: column; gap: 16px; }
.settings-card { border-radius: 12px; }
.card-header { display: flex; align-items: center; gap: 8px; color: var(--ppot-text-primary); font-weight: 600; font-size: 15px; }
.hint { color: var(--ppot-text-secondary); font-size: 12px; margin-left: 12px; }

.conflict-options { display: flex; flex-direction: column; gap: 8px; width: 100%; }
.conflict-option {
  display: flex; align-items: flex-start; gap: 12px; padding: 12px 16px;
  border: 1px solid var(--ppot-border); border-radius: 8px; cursor: pointer; transition: all 0.2s;
}
.conflict-option:hover { border-color: var(--ppot-accent); background: rgba(108, 92, 231, 0.05); }
.conflict-option.active { border-color: var(--ppot-accent); background: rgba(108, 92, 231, 0.1); }
.opt-radio { width: 18px; height: 18px; border-radius: 50%; border: 2px solid var(--ppot-accent); display: flex; align-items: center; justify-content: center; flex-shrink: 0; margin-top: 2px; }
.opt-dot { width: 8px; height: 8px; border-radius: 50%; background: var(--ppot-accent); }
.opt-label { font-size: 14px; font-weight: 500; color: var(--ppot-text-primary); }
.opt-desc { font-size: 12px; color: var(--ppot-text-secondary); margin-top: 2px; }

.key-warning { color: var(--ppot-warning); font-size: 12px; margin-top: 8px; }

.about-content { text-align: center; padding: 16px 0; }
.about-logo { width: 64px; height: 64px; border-radius: 16px; background: linear-gradient(135deg, var(--ppot-accent), var(--ppot-accent-hover)); display: flex; align-items: center; justify-content: center; font-size: 28px; font-weight: 800; color: #fff; margin: 0 auto 16px; }
.about-content h3 { margin: 0 0 8px; color: var(--ppot-text-primary); }
.about-content p { margin: 0; color: var(--ppot-text-secondary); }
.tech-badges { margin-top: 16px; }
</style>
