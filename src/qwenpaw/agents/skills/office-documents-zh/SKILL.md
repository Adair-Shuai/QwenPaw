---
name: office-documents
description: "使用 officecli 工具创建、读取、修改 Word/Excel/PowerPoint 文档。当需要创建 .docx/.xlsx/.pptx 文件、编辑文档内容、查看文档截图、验证格式或合并模板时触发。包括：从零创建演示文稿/报告/表格；修改现有文档的元素属性；截图查看渲染效果；验证文档格式正确性。"
license: Proprietary. LICENSE.txt has complete terms
metadata:
  builtin_skill_version: "1.3"
  qwenpaw:
    emoji: "📄"
---

# Office 文档操作（OfficeCLI）

## 前置依赖

- **officecli**：AI 专用的 Office 处理工具，支持 Word/Excel/PPT 的创建、修改及高保真渲染
- 安装地址：https://github.com/iOfficeAI/OfficeCLI/releases
- 本地 DOCX 和 DOCM 正文表格可以直接用 `office_view_document(mode="tables")` 读取，其他模式需要 OfficeCLI。

## 工具清单

本地 Office 文件优先使用已启用的 `office_*` 函数。所需函数暂未显示时，用 `search_tools` 按函数名查找。仅在内置工具缺少所需操作时，再考虑通过 Shell 调用 OfficeCLI。

### 默认工具（默认启用）

| 工具 | 用途 | 写权限 |
|------|------|--------|
| `office_create_document` | 创建空白文档 | 是 |
| `office_add_element` | 添加元素（幻灯片/形状/段落/工作表等） | 是 |
| `office_set_properties` | 设置元素属性 | 是 |
| `office_get_element` | 获取元素详情 | 否 |
| `office_query_elements` | 查询元素（CSS 选择器） | 否 |
| `office_remove_element` | 删除元素 | 是 |
| `office_view_document` | 读回正文、单元格或结构（text/outline/tables/html/issues/forms） | 否 |
| `office_check_pagination` | 后台核对 Word 页数、分页位置、表格和标题所在页 | 否 |
| `office_view_screenshot` | 检查视觉版式，默认用 HTML 渲染 | 否 |
| `office_validate_document` | 检查结构、公式与版式风险，可指定关键文字 | 否 |
| `office_replace_text` | 预览替换范围，写入后逐处核对 | 是 |
| `office_merge_template` | 合并模板数据 | 是 |
| `office_batch_operations` | 批量操作 | 是 |

### 高级工具（按需启用，`enabled_by_default=False`）

这些工具默认不加载，以减少工具选择的认知开销。需要精细控制时再启用。

| 工具 | 用途 | 写权限 |
|------|------|--------|
| `office_move_element` | 移动/重排文档内元素 | 是 |
| `office_swap_elements` | 交换两个元素的位置 | 是 |
| `office_get_text` | 提取文档纯文本 | 否 |
| `office_get_stats` | 获取文档统计信息（页数、字数、形状数） | 否 |
| `office_import_data` | 导入 CSV/JSON 数据到 Excel | 是 |
| `office_refresh_fields` | 刷新目录/页码/交叉引用（docx） | 是 |
| `office_raw_get` | 读取原始 OOXML 部件（50KB 截断） | 否 |
| `office_raw_set` | 通过 XPath 修改原始 OOXML | 是 |

> **提示：** 如需完整 CLI 参考（L1→L2→L3 策略、所有元素类型、属性格式），加载 `officecli-reference` 技能。如需格式特定的深度 schema，加载 `officecli-docx`、`officecli-pptx` 或 `officecli-xlsx`。

## 标准工作流

### 创建文档

```
1. office_create_document("report.pptx")
2. office_add_element("report.pptx", "/", "slide", {"title": "标题页"})
3. office_add_element("report.pptx", "/slide[1]", "shape", {"type": "text", "content": "内容"})
4. office_view_document("report.pptx", "text")  → 读回内容
5. office_validate_document("report.pptx")  → 校验文档结构
```

### 修改现有文档

```
1. office_view_document("existing.docx", "outline")  → 查看结构
2. office_get_element("existing.docx", "/", 2)  → 查看根元素及子元素
3. office_set_properties("existing.docx", "/paragraph[3]", {"text": "新内容"})
4. office_view_document("existing.docx", "text")  → 确认修改已保存
5. office_validate_document("existing.docx")  → 校验文档结构
```

### 模板合并

```
1. office_merge_template("template.docx", "output.docx", {"name": "张三", "date": "2024-01-01"})
2. office_view_document("output.docx", "text")  → 核对合并结果
3. office_validate_document("output.docx")  → 校验文档结构
```

## 属性格式

| 类型 | 格式 | 示例 |
|------|------|------|
| 尺寸 | 数字+单位 | `2cm`, `1in`, `72pt`, `96px` |
| 颜色 | 十六进制/名称/RGB | `FF0000`, `red`, `rgb(255,0,0)`, `accent1` |
| 字号 | 数字+单位 | `14`, `14pt`, `10.5pt` |
| 布尔 | true/false | `true`, `false` |

## 中文/CJK 论文格式速查表

创建中文学术论文、报告等文档时，直接在 `office_add_element` 的 `props` 中设置以下属性，无需再调用 `office_set_properties`。

### 常用中文字号对照

| 中文字号 | pt 值 | 属性值 | 常见用途 |
|---------|-------|--------|---------|
| 初号 | 42pt | `"42pt"` | 大标题 |
| 小初 | 36pt | `"36pt"` | 封面标题 |
| 一号 | 26pt | `"26pt"` | |
| 小一 | 24pt | `"24pt"` | |
| 二号 | 22pt | `"22pt"` | 论文标题 |
| 小二 | 18pt | `"18pt"` | 节标题 |
| 三号 | 16pt | `"16pt"` | 章标题 |
| 小三 | 15pt | `"15pt"` | |
| 四号 | 14pt | `"14pt"` | 节标题 |
| 小四 | 12pt | `"12pt"` | **正文（最常用）** |
| 五号 | 10.5pt | `"10.5pt"` | 摘要、图表题注 |
| 小五 | 9pt | `"9pt"` | 页眉页脚、脚注 |

### 正文段落（宋体小四）

```python
office_add_element("论文.docx", "/body", "paragraph", {
    "text": "正文内容……",
    "font": {"eastAsia": "宋体", "ascii": "Times New Roman"},
    "size": "12pt",
    "align": "justify",          # 两端对齐
    "firstLineIndent": "480",    # 首行缩进2字符（12pt × 2 × 20 twips/pt = 480）
    "lineSpacing": "1.5x",       # 1.5倍行距
})
```

> **注意：** `firstLineIndent` 使用 twips（缇），不是 CSS 单位。1 pt = 20 twips。2 个 12pt 汉字 = 2 × 12 × 20 = 480 twips。不要用 `"2em"` 或 `"2char"`。

### 标题

```python
# 论文标题：黑体二号居中
office_add_element("论文.docx", "/body", "paragraph", {
    "text": "基于常规测井资料的储层评价方法研究",
    "font": {"eastAsia": "黑体"},
    "size": "22pt",
    "bold": True,
    "align": "center",
    "spaceAfter": "12pt",
})

# 一级标题：黑体三号
office_add_element("论文.docx", "/body", "paragraph", {
    "text": "1 引言",
    "style": "Heading1",
    "font": {"eastAsia": "黑体"},
    "size": "16pt",
    "bold": True,
})

# 二级标题：黑体四号
office_add_element("论文.docx", "/body", "paragraph", {
    "text": "3.1 测井曲线标准化",
    "style": "Heading2",
    "font": {"eastAsia": "黑体"},
    "size": "14pt",
    "bold": True,
})
```

### 摘要与关键词

```python
# "摘要："加粗 + 正文宋体小四
office_add_element("论文.docx", "/body", "paragraph", {
    "text": "摘 要：本文针对碎屑岩储层……",
    "font": {"eastAsia": "宋体"},
    "size": "12pt",
    "firstLineIndent": "480",
    "lineSpacing": "1.5x",
})
```

### 表格（三线表）

```python
# 创建三线表：先 add 表格，再逐行设置
office_add_element("论文.docx", "/body", "table", {
    "rows": 5, "cols": 4, "width": "100%"
})
# 表头行
office_set_properties("论文.docx", "/body/tbl[1]/tr[1]", {
    "header": True,
    "c1": "层段", "c2": "深度(m)", "c3": "孔隙度(%)", "c4": "解释结论",
})
# 三线表样式：表头上下加线、底部加线
office_set_properties("论文.docx", "/body/tbl[1]/tr[1]/tc[1]/p[1]", {
    "pbdr.top": "single;12;000000",     # 顶部粗线
    "pbdr.bottom": "single;6;000000",   # 表头底部细线
})
office_set_properties("论文.docx", "/body/tbl[1]/tr[5]/tc[1]/p[1]", {
    "pbdr.bottom": "single;12;000000",  # 底部粗线
})
```

### 图片插入

```python
office_add_element("论文.docx", "/body/p[5]", "image", {
    "src": "well_log_figure.png",
    "width": "13cm",
    "alt": "图1 X井测井曲线综合图",
})
# 图题（宋体五号加粗居中）
office_add_element("论文.docx", "/body", "paragraph", {
    "text": "图1 X井 2150–2300m 测井曲线综合图",
    "font": {"eastAsia": "宋体"},
    "size": "10.5pt",
    "bold": True,
    "align": "center",
})
```

### 页眉页脚与页码

```python
# 页眉
office_add_element("论文.docx", "/", "header", {
    "type": "default",
    "text": "测井解释技术研究",
    "font": {"eastAsia": "宋体"},
    "size": "9pt",
    "align": "center",
})
# 页脚（带自动页码域）
office_add_element("论文.docx", "/", "footer", {
    "type": "default",
    "text": "第 ",
    "field": "page",
    "size": "9pt",
    "align": "center",
})
```

### 常见错误与正确写法

| 错误写法 | 正确写法 | 说明 |
|---------|---------|------|
| `{"font_eastAsia": "宋体"}` | `{"font.eastAsia": "宋体"}` 或 `{"font": {"eastAsia": "宋体"}}` | 点分隔或嵌套 dict |
| `{"firstLineIndent": "2em"}` | `{"firstLineIndent": "480"}` | twips，非 CSS 单位 |
| `{"lineSpacing": "1.5"}` | `{"lineSpacing": "1.5x"}` | 需要 `x` 后缀 |
| `{"size": 12}` | `{"size": "12pt"}` | 字符串，带单位 |

## 嵌套属性自动展开

`office_add_element` 和 `office_set_properties` 支持**嵌套 dict 属性**，会自动展开为点分隔格式：

| 传入 | 实际 CLI 参数 |
|------|-------------|
| `{"font": {"eastAsia": "宋体"}}` | `--prop font.eastAsia=宋体` |
| `{"font": {"eastAsia": "宋体", "ascii": "Times New Roman"}}` | `--prop font.eastAsia=宋体 --prop font.ascii=Times New Roman` |
| `{"font.eastAsia": "宋体"}` | `--prop font.eastAsia=宋体`（直接透传） |
| `{"bold": True}` | `--prop bold=true`（布尔自动转换） |

两种写法等价，按个人习惯选择即可。

## 批量操作（office_batch_operations）

批量操作的字段名为 `command`（也接受 `op` 作为别名）。旧版 docstring 中的 `action` 会被自动映射为 `command`，但**新代码应使用 `command`**。

```python
# 正确写法
office_batch_operations("论文.docx", [
    {"command": "add", "parent": "/body", "type": "paragraph",
     "props": {"text": "第一段", "size": "12pt"}},
    {"command": "add", "parent": "/body", "type": "paragraph",
     "props": {"text": "第二段", "size": "12pt"}},
    {"command": "set", "path": "/body/p[1]",
     "props": {"font": {"eastAsia": "宋体"}, "align": "justify"}},
])
```

> **注意：** 批量操作中的 `props` 也支持嵌套 dict 自动展开。

## 元素路径

路径使用类似 XPath 的语法：

| 路径 | 含义 |
|------|------|
| `/` | 文档根 |
| `/slide[1]` | 第 1 张幻灯片 |
| `/slide[1]/shape[2]` | 第 1 张幻灯片的第 2 个形状 |
| `/sheet[1]/row[3]/cell[2]` | 第 1 个工作表第 3 行第 2 列 |
| `/paragraph[1]` | 第 1 个段落 |

## 核对内容与版式

1. 调用 `office_validate_document(file_path, required_text=["项目名称", "审核意见"])`，将示例替换为实际要核对的短语。未指定关键文字时可以省略这个参数。指定后会在段落、单元格或幻灯片对象内逐项查找，并提示疑似未填的模板标记。以返回的 `status` 为准。遇到 `failed` 按结构错误位置修复，遇到 `review` 复核具体风险，遇到 `advisory` 判断是否为有意排版，遇到 `unverified` 说明未完成的检查。修改后用相同参数复查。
   - Word 的 `text` 和 `outline` 模式会附带 `word_tables`。有后续行时调用 `office_view_document(file_path, mode="tables", table_start_row=next_row)`，把 `next_row` 换成返回的行号。单元格内容被截断时用 `office_query_elements(file_path, selector="tc")` 补读。
   - Excel 可用 `office_view_document(file_path, mode="text", cell_range="预算!B2:D5")` 核对指定范围。检查 `issues` 的公式、引用和缓存提示，以及 `cell_errors` 中的错误值。PPT 重点核对 `issues` 标出的文本溢出和越界对象。
   - 替换前可用 `office_replace_text(..., preview_only=True)` 查看位置和出现次数。单处替换传 `all_matches=False`。若已保存但未能核实，先检查 `unverified_paths`，不要直接重复替换。
2. 验收 DOCX 或 DOCM 的分页时，先调用 `office_check_pagination(file_path, markers=["经理意见", "报告正文"])`，将示例换成文档中的实际短语。`ok=true` 表示测量完成，仍要对照要求检查结果。例如，审核表应完整放在第 1 页时，检查所有相关表格的 `first_page` 和 `last_page` 是否均为 1。正文应从第 2 页开始时，检查正文标题的 `at_start` 是否包含 2。检查可能的空白页和溢出，用 `next_page` 的值作为下次调用的 `start_page` 查看后续各页。
3. 需要检查表格宽度、对齐、遮挡或用户要求截图时，用 `office_view_screenshot(file_path, page=1, render="html")` 查看对应页及相邻页。修改后重新检查受影响的页面。

说明使用的渲染方式。后台 HTML 结果不能保证 Word 原生分页一致。后台检查无法确认时，说明原因和未验证范围，不自动打开 Word、Pages，不尝试桌面截图或 AppleScript。只有用户明确要求原生 Office 渲染时，才能指定 `render="native"`。

检查要点：
- 元素是否重叠
- 文本是否溢出
- 颜色对比度是否足够
- 布局间距是否合理
- 是否有残留的占位符文本

如果发现问题，使用 `office_set_properties` 修正后复查。渲染失败时，先排查具体原因，避免重复执行相同的失败操作。

## 关联技能

如需更深入的知识，加载以下配套技能：

| 技能 | 何时加载 |
|------|---------|
| `officecli-reference` | 需要完整 CLI 命令参考、L1→L2→L3 策略或常见陷阱 |
| `officecli-docx` | 处理 .docx 且需要完整元素 schema（样式、目录、修订追踪、域） |
| `officecli-pptx` | 处理 .pptx 且需要完整元素 schema（动画、过渡、图表、连接符） |
| `officecli-xlsx` | 处理 .xlsx 且需要完整元素 schema（透视表、条件格式、数据验证） |
