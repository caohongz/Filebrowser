<script setup lang="ts">
import type { DataItem } from '../api/client';

defineProps<{
  items: DataItem[];
  loading?: boolean;
}>();

const emit = defineEmits<{
  select: [item: DataItem];
  delete: [id: string];
}>();

function typeTagType(type: string) {
  const map: Record<string, string> = { file: '', text: 'success', bookmark: 'warning', note: 'info', config: 'danger' };
  return map[type] || '';
}

function formatTime(iso: string) {
  return new Date(iso).toLocaleString('zh-CN', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}
</script>

<template>
  <div class="data-list" v-loading="loading">
    <el-empty v-if="items.length === 0" description="暂无数据项" :image-size="80" />
    <div v-else class="list-items">
      <div
        v-for="item in items"
        :key="item.id"
        class="list-item"
        @click="emit('select', item)"
      >
        <div class="item-header">
          <el-tag :type="typeTagType(item.type)" size="small" class="type-tag">{{ item.type }}</el-tag>
          <span class="source-badge">{{ item.source }}</span>
          <span class="version-badge">v{{ item.version }}</span>
          <el-button
            link
            size="small"
            type="danger"
            class="delete-btn"
            @click.stop="emit('delete', item.id)"
          >
            <el-icon><Delete /></el-icon>
          </el-button>
        </div>
        <div class="item-content">
          {{ item.encrypted ? '[已加密]' : item.content.substring(0, 120) }}
          <span v-if="!item.encrypted && item.content.length > 120">...</span>
        </div>
        <div class="item-footer">
          <span class="tag-list">
            <el-tag v-for="tag in item.tags.slice(0, 3)" :key="tag" size="small" type="info" class="item-tag">{{ tag }}</el-tag>
          </span>
          <span class="update-time">{{ formatTime(item.updatedAt) }}</span>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.data-list { width: 100%; }
.list-items { display: flex; flex-direction: column; gap: 8px; }
.list-item {
  background: var(--ppot-bg-card);
  border: 1px solid var(--ppot-border);
  border-radius: 8px;
  padding: 12px 14px;
  cursor: pointer;
  transition: all 0.15s;
}
.list-item:hover { border-color: var(--ppot-accent); background: rgba(108, 92, 231, 0.05); }
.item-header { display: flex; align-items: center; gap: 6px; margin-bottom: 6px; }
.type-tag { flex-shrink: 0; }
.source-badge { font-size: 11px; color: var(--ppot-text-secondary); background: rgba(255,255,255,0.05); padding: 1px 6px; border-radius: 4px; }
.version-badge { font-size: 11px; color: var(--ppot-text-secondary); margin-left: auto; }
.delete-btn { opacity: 0; transition: opacity 0.15s; padding: 0 2px; }
.list-item:hover .delete-btn { opacity: 1; }
.item-content { font-size: 13px; color: var(--ppot-text-secondary); line-height: 1.5; margin-bottom: 8px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.item-footer { display: flex; align-items: center; justify-content: space-between; }
.tag-list { display: flex; gap: 4px; }
.item-tag { font-size: 11px !important; }
.update-time { font-size: 11px; color: var(--ppot-text-secondary); }
</style>
