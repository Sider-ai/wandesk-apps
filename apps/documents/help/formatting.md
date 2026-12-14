# 字符与段落排版

设置字体、磅值、颜色、对齐和行距，区分选区与后续输入。

## 编辑入口

- `app.engine.setRunFormat(patch)` 修改当前选区的字符属性。
- 先确认 `app.engine` 存在，且 readOnly 和 viewOnly 都为假。
- `app.engine.model.range` 给出选区的起止位置。
- 起止相同表示光标，改变输入格式不会重排整篇已有文字。
- `app.engine.execute(action, onFailure, options, quiet = false)` 负责提交输入法、重排和变更通知。
- 直接改模型对象会绕过编辑会话。

## 字符属性

- `fontSize` 用 pt，1 到 1638，步长 0.5。
- `bold`、`italic`、`underline` 为布尔值。
- `color` 使用六位 RGB，如 `"1D4ED8"`，自动色为 `"auto"`。
- `fontAscii` 和 `fontHAnsi` 分别指定 ASCII 和高位拉丁字体。
- `fontEastAsia` 指定东亚字体，`fontCs` 指定复杂文字字体。
- 内置字体名为 `Noto Sans`。其他字体依赖环境，缺字时检查替代效果。
- 字体名须为 1 到 253 个可打印字符。

## 段落

- `app.engine.setParagraphAlignment(side)` 支持 left、center、right、both、distribute、thaiDistribute。
- 两端对齐用 both。段落方向用 `app.engine.setParagraphDirection(rtl)`。
- `app.engine.setParagraphLineSpacing(value)` 接收含 lineRule 和 lineSpacing 的对象。
- auto 取 0 到 5 倍行高，编码时才按 240 分之一行取整。
- exact 固定行高，atLeast 设置最小行高，二者均为 0 到 600 pt，步长 0.05。
- 传 null 清除直接行距设置，恢复继承。
- 含图片的段落优先用 atLeast，避免固定行高裁切。

## 突出已选文字

```js
const e = app.engine;
if (!e || e.readOnly || e.viewOnly) throw Error("请打开可编辑文档");
const [a,b] = e.model.range;
if (a === b) throw Error("请先选择文字");
e.setRunFormat({fontSize: 14, bold: true, color: "1D4ED8"});
return app.overview();
```

## 设置正文段落

```js
const e = app.engine;
e.setParagraphAlignment("both");
const ok = e.setParagraphLineSpacing({lineRule:"auto", lineSpacing:1.5});
return {ok, range:e.model.range};
```

## 核对结果

1. 检查范围是否跨过段落末尾。
2. 部分编辑器包装方法没有返回值，用工具栏和截图确认字号。
3. 排版不会改变纯文本，不能用文本相等判断排版是否生效。
4. 需要持久化确认时等待 `app.doc.flush()`。

## 源码位置

- `src/main.js`
- `src/engine/canvas-editor.js`
- `src/engine/model.js`
- `src/engine/formatting.js`
- `src/engine/font-families.js`
- `src/engine/line-spacing.js`
