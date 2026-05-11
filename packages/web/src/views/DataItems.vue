<script setup lang="ts">
import { ref, onMounted, reactive } from 'vue';
import { dataApi, type DataItem } from '../api/client';
import { useDeviceStore } from '../stores/device';
import { ElMessage, ElMessageBox } from 'element-plus';

const deviceStore = useDeviceStore();
const items = ref<DataItem[]>([]);
const total = ref(0);
const loading = ref(false);
const selectedItem = ref<DataItem | null>(null);
const showDetailDialog = ref(false);
const showCreateDialog = ref(false);
const itemVersions = ref<Array<{ version: number; createdAt: string }>>([]);

const filter = reactive({
  type: '',
  source: '',
  deviceId: '',
  since: '',
  page: 1,
  limit: 20,
});

const createForm = ref({
  source: 'manual',
  type: 'text' as string,
  content: '',
  tags: [] as string[],
  newTag: '',
});

const typeOptions = [
  { value: '', label: '全部类型' },
  { value: 'file', label: '文件' },
  { value: 'text', label: '文本' },
  { value: 'bookmark', label: '书签' },
  { value: 'note', label: '笔记' },
  { value: 'config', label: '配置' },
];

async function loadItems() {
  loading.value = true;
  try {
    const params: Record<string, string | number> = {
      limit: filter.limit,
      offset: (filter.page - 1) * filter.limit,
    };
    if (filter.type) params.type = filter.type;
    if (filter.source) params.source = filter.source;
    if (filter.deviceId) params.deviceId = filter.deviceId;
    if (filter.since) params.since = new Date(filter.since).toISOString();

    const res = await dataApi.list(params);
    if (res.data.success && res.data.data) {
      items.value = res.data.data;
      total.value = res.data.meta?.total || 0;
    }
  } finally {
    loading.value = false;
  }
}

async function createItem() {
  if (!createForm.value.content.trim()) {
    ElMessage.warning('内容不能为空');
    return;
  }
  try {
    const res = await dataApi.create({
      source: createForm.value.source,
      type: createForm.value.type as DataItem['type'],
      content: createForm.value.content,
      metadata: {},
      tags: createForm.value.tags,
      deviceId: deviceStore.currentDeviceId,
    });
    if (res.data.success) {
      ElMessage.success('创建成功');
      showCreateDialog.value = false;
      createForm.value = { source: 'manual', type: 'text', content: '', tags: [], newTag: '' };
      loadItems();
    }
  } catch {
    ElMessage.error('创建失败');
  }
}

async function deleteItem(id: string) {
  await ElMessageBox.confirm('确定要删除此数据项吗？', '警告', { type: 'warning' });
  const res = await dataApi.delete(id);
  if (res.data.success) {
    ElMessage.success('已删除');
    loadItems();
  }
}

async function openDetail(item: DataItem) {
  selectedItem.value = item;
  showDetailDialog.value = true;
  const vRes = await dataApi.versions(item.id);
  if (vRes.data.success && Array.isArray(vRes.data.data)) {
    itemVersions.value = vRes.data.data as Array<{ version: number; createdAt: string }>;
  }
}

function addTag() {
  const tag = createForm.value.newTag.trim();
  if (tag && !createForm.value.tags.includes(tag)) {
    createForm.value.tags.push(tag);
  }
  createForm.value.newTag = '';
}

function removeTag(tag: string) {
  createForm.value.tags = createForm.value.tags.filter((t) => t !== tag);
}

function formatTime(iso: string) {
  return new Date(iso).toLocaleString('zh-CN');
}

function typeTagType(type: string) {
  const map: Record<string, string> = { file: '', text: 'success', bookmark: 'warning', note: 'info', config: 'danger' };
  return map[type] || '';
}

function resetFilter() {
  filter.type = '';
  filter.source = '';
  filter.deviceId = '';
  filter.since = '';
  filter.page = 1;
  loadItems();
}

onMounted(() => loadItems());
</script>

<template>
  <div class="page-wrapper">
    <div class="page-header">
      <div>
        <h1 class="page-title">数据管理</h1>
        <p class="page-subtitle">管理所有同步的数据项</p>
      </div>
      <el-button type="primary" class="btn-primary" @click="showCreateDialog = true">
        <el-icon><Plus /></el-icon> 新建数据项
      </el-button>
    </div>

    <div class="content-area">
      <!-- 左侧过滤面板 -->
      <div class="filter-panel">
        <div class="filter-title">筛选条件</div>
        <el-form label-position="top" size="small">
          <el-form-item label="数据类型">
            <el-select v-model="filter.type" placeholder="全部" clearable style="width: 100%" @change="loadItems">
              <el-option v-for="t in typeOptions" :key="t.value" :label="t.label" :value="t.value" />
            </el-select>
          </el-form-item>
          <el-form-item label="数据来源">
            <el-input v-model="filter.source" placeholder="file/clipboard..." clearable @change="loadItems" />
          </el-form-item>
          <el-form-item label="更新时间（起）">
            <el-date-picker v-model="filter.since" type="date" placeholder="选择日期" style="width: 100%" @change="loadItems" />
          </el-form-item>
          <el-button style="width: 100%; margin-top: 4px" @click="resetFilter">重置筛选</el-button>
        </el-form>
      </div>

      <!-- 右侧数据表格 -->
      <div class="table-area">
        <el-table :data="items" v-loading="loading" style="width: 100%" row-class-name="data-row">
          <el-table-column prop="type" label="类型" width="90">
            <template #default="{ row }">
              <el-tag :type="typeTagType(row.type)" size="small">{{ row.type }}</el-tag>
            </template>
          </el-table-column>
          <el-table-column prop="source" label="来源" width="100" />
          <el-table-column label="内容预览" min-width="200">
            <template #default="{ row }">
              <span class="content-preview">
                {{ row.encrypted ? '[已加密]' : row.content.substring(0, 80) }}
              </span>
            </template>
          </el-table-column>
          <el-table-column label="标签" width="150">
            <template #default="{ row }">
              <el-tag v-for="tag in row.tags.slice(0, 2)" :key="tag" size="small" class="tag-item">{{ tag }}</el-tag>
              <span v-if="row.tags.length > 2" style="color: var(--ppot-text-secondary); font-size: 11px">
                +{{ row.tags.length - 2 }}
              </span>
            </template>
          </el-table-column>
          <el-table-column prop="version" label="版本" width="65" align="center" />
          <el-table-column label="更新时间" width="140">
            <template #default="{ row }">
              <span style="font-size: 12px; color: var(--ppot-text-secondary)">{{ formatTime(row.updatedAt) }}</span>
            </template>
          </el-table-column>
          <el-table-column label="操作" width="120" fixed="right">
            <template #default="{ row }">
              <el-button link size="small" @click="openDetail(row)">详情</el-button>
              <el-button link size="small" type="danger" @click="deleteItem(row.id)">删除</el-button>
            </template>
          </el-table-column>
        </el-table>

        <el-pagination
          v-model:current-page="filter.page"
          :page-size="filter.limit"
          :total="total"
          layout="total, prev, pager, next"
          style="margin-top: 16px; justify-content: flex-end"
          @current-change="loadItems"
        />
      </div>
    </div>

    <!-- 创建数据项弹窗 -->
    <el-dialog v-model="showCreateDialog" title="新建数据项" width="560px">
      <el-form label-position="top">
        <el-row :gutter="12">
          <el-col :span="12">
            <el-form-item label="数据来源">
              <el-input v-model="createForm.source" placeholder="manual" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="数据类型">
              <el-select v-model="createForm.type" style="width: 100%">
                <el-option value="text" label="文本" />
                <el-option value="file" label="文件" />
                <el-option value="note" label="笔记" />
                <el-option value="bookmark" label="书签" />
                <el-option value="config" label="配置" />
              </el-select>
            </el-form-item>
          </el-col>
        </el-row>
        <el-form-item label="内容" required>
          <el-input v-model="createForm.content" type="textarea" :rows="5" placeholder="输入数据内容..." />
        </el-form-item>
        <el-form-item label="标签">
          <div class="tag-input-area">
            <el-tag v-for="tag in createForm.tags" :key="tag" closable @close="removeTag(tag)" class="tag-item">{{ tag }}</el-tag>
            <el-input v-model="createForm.newTag" size="small" style="width: 120px" placeholder="添加标签" @keyup.enter="addTag" />
            <el-button size="small" @click="addTag">添加</el-button>
          </div>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="showCreateDialog = false">取消</el-button>
        <el-button type="primary" class="btn-primary" @click="createItem">创建</el-button>
      </template>
    </el-dialog>

    <!-- 数据详情弹窗 -->
    <el-dialog v-model="showDetailDialog" title="数据项详情" width="640px" v-if="selectedItem">
      <el-tabs>
        <el-tab-pane label="基本信息">
          <el-descriptions :column="2" border size="small">
            <el-descriptions-item label="ID" :span="2"><code class="mono" style="font-size: 12px">{{ selectedItem.id }}</code></el-descriptions-item>
            <el-descriptions-item label="类型"><el-tag :type="typeTagType(selectedItem.type)" size="small">{{ selectedItem.type }}</el-tag></el-descriptions-item>
            <el-descriptions-item label="来源">{{ selectedItem.source }}</el-descriptions-item>
            <el-descriptions-item label="版本">v{{ selectedItem.version }}</el-descriptions-item>
            <el-descriptions-item label="加密"><el-tag :type="selectedItem.encrypted ? 'warning' : 'info'" size="small">{{ selectedItem.encrypted ? '已加密' : '明文' }}</el-tag></el-descriptions-item>
            <el-descriptions-item label="创建时间">{{ formatTime(selectedItem.createdAt) }}</el-descriptions-item>
            <el-descriptions-item label="更新时间">{{ formatTime(selectedItem.updatedAt) }}</el-descriptions-item>
          </el-descriptions>
          <div style="margin-top: 16px">
            <div style="color: var(--ppot-text-secondary); font-size: 12px; margin-bottom: 6px">内容</div>
            <div class="content-box">{{ selectedItem.encrypted ? '[内容已加密]' : selectedItem.content }}</div>
          </div>
        </el-tab-pane>
        <el-tab-pane label="版本历史">
          <el-timeline v-if="itemVersions.length > 0">
            <el-timeline-item v-for="v in itemVersions" :key="v.version" :timestamp="formatTime(v.createdAt)" type="primary">
              版本 {{ v.version }}
            </el-timeline-item>
          </el-timeline>
          <div v-else class="empty-hint">暂无版本历史</div>
        </el-tab-pane>
      </el-tabs>
    </el-dialog>
  </div>
</template>

<style scoped>
.page-wrapper { padding: 24px; max-width: 1400px; height: 100vh; display: flex; flex-direction: column; }
.page-header { display: flex; align-items: flex-start; justify-content: space-between; margin-bottom: 20px; flex-shrink: 0; }
.page-title { margin: 0; font-size: 24px; font-weight: 700; color: var(--ppot-text-primary); }
.page-subtitle { margin: 4px 0 0; color: var(--ppot-text-secondary); font-size: 13px; }

.content-area { display: flex; gap: 16px; flex: 1; overflow: hidden; }
.filter-panel { width: 200px; flex-shrink: 0; }
.filter-title { font-weight: 600; color: var(--ppot-text-secondary); font-size: 12px; text-transform: uppercase; letter-spacing: 0.5px; margin-bottom: 12px; }
.table-area { flex: 1; overflow: hidden; display: flex; flex-direction: column; }
.content-preview { font-size: 13px; color: var(--ppot-text-secondary); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 200px; display: block; }
.tag-item { margin-right: 4px; margin-bottom: 4px; }
.tag-input-area { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
.content-box { background: var(--ppot-bg-primary); border: 1px solid var(--ppot-border); border-radius: 6px; padding: 12px; font-size: 13px; color: var(--ppot-text-secondary); max-height: 200px; overflow-y: auto; white-space: pre-wrap; word-break: break-all; }
.empty-hint { color: var(--ppot-text-secondary); text-align: center; padding: 32px 0; font-size: 13px; }
.mono { font-family: monospace; }
</style>
