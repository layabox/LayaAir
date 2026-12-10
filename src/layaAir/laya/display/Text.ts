import { Sprite } from "./Sprite";
import { BitmapFont } from "./BitmapFont";
import { TextStyle } from "./css/TextStyle"
import { Event } from "../events/Event"
import { Point } from "../maths/Point"
import { Rectangle } from "../maths/Rectangle"
import { WordText } from "../utils/WordText"
import { ILaya } from "../../ILaya";
import { Config } from "../../Config";
import { Utils } from "../utils/Utils";
import { DrawRectCmd } from "./cmd/DrawRectCmd";
import { HtmlElement, HtmlElementType } from "../html/HtmlElement";
import { HtmlLink } from "../html/HtmlLink";
import { Pool } from "../utils/Pool";
import { IHtmlObject } from "../html/IHtmlObject";
import { HideFlags } from "../Const";
import { HtmlParser } from "../html/HtmlParser";
import { UBBParser } from "../html/UBBParser";
import { HtmlParseOptions } from "../html/HtmlParseOptions";
import { Browser } from "../utils/Browser";

/**
 * @en The Text class is used to create display objects to show text.
 * Note: If the runtime system cannot find the specified font, it will render the text with the system default font, which may cause display anomalies. (Usually, it displays normally on computers, but may display abnormally on some mobile devices due to the lack of the set font.)
 *  - Event.CHANGE event dispatched after the text content changes.
 * @zh Text类用于创建显示对象以显示文本。
 * 注意：如果运行时系统找不到设定的字体，则用系统默认的字体渲染文字，从而导致显示异常。(通常电脑上显示正常，在一些移动端因缺少设置的字体而显示异常)。
 *  - Event.CHANGE 事件表示文本内容发生改变后调度。
 */
export class Text extends Sprite {

    /**
     * @en Visible without any clipping.
     * @zh visible不进行任何裁切。
     */
    static VISIBLE: string = "visible";
    /**
     * @en Scroll does not display character pixels outside the text area and supports the scroll interface.
     * @zh scroll 不显示文本域外的字符像素，并且支持 scroll 接口。
     */
    static SCROLL: string = "scroll";
    /**
     * @en Hidden does not display characters beyond the text area.
     * @zh hidden 不显示超出文本域的字符。
     */
    static HIDDEN: string = "hidden";
    /**
     * @en Shrink the entire text to fit the text box when it exceeds the text area.
     * @zh shrink 超出文本域时，文本整体缩小以适应文本框。
     */
    static SHRINK: string = "shrink";
    /**
     * @en Ellipsis truncates the text and displays an ellipsis at the end when it exceeds the text area.
     * @zh ellipsis 超出文本域时，文本被截断，并且文本最后显示省略号。
     */
    static ELLIPSIS: string = "ellipsis";

    /**
     * @en Language pack, a collection of key:value pairs, indexed by key, replaced with target value language.
     * @zh 语言包，是一个包含key:value的集合，用key索引，替换为目标value语言。
     */
    static langPacks: Record<string, string>;
    /**
     * @en Whether the display order is from right to left.
     * @zh 是否是从右向左的显示顺序。
     */
    static RightToLeft: boolean = false;

    /**
     * @en Predicted length text, used to improve calculation efficiency, find the largest character for different languages.
     * @zh 预测长度的文字，用来提升计算效率，不同语言找一个最大的字符即可。
     */
    static _testWord: string = "游";
    static _passwordChar = "●";

    static splitStr: (text: string) => string[] = defaultSplitStr;
    static punctuationChars: number[] = Array.from(".,，。、!！；;”’)）]】}》").map(char => char.charCodeAt(0));
    static lineEndForbiddenChars: number[] = Array.from("(（<《[［{｛【〈〔“‘「『").map(char => char.charCodeAt(0));
    static wordBoundaryTest: RegExp = /(?:[+-]?\d+(?:\.\d+)*(?:[%％])?|[a-zA-Z0-9\!-\+\/_]+(?:\.[0-9\!-\+\/_]+)*)$/;

    /**
     * @en Dictionary of bitmap fonts.
     * @zh 位图字体字典。
     */
    private static _bitmapFonts: Record<string, BitmapFont> = {};

    /**
     * @en Mark whether this text ignores the language pack.
     * @zh 标记此文本是否忽略语言包。
     */
    ignoreLang: boolean;

    /**
     * @en Represents the text content string.
     * @zh 表示文本内容字符串。
     */
    protected _text: string;

    /**
     * @en Represents the text overflow property.
     * @zh 表示文本的溢出属性。
     */
    protected _overflow: string = Text.VISIBLE;

    /**
     * @en Split render.
     * @zh 拆分渲染。
     */
    protected _singleCharRender: boolean = false;
    protected _textStyle: TextStyle;
    protected _prompt: string = '';

    /**
     * @en The color of the input prompt.
     * @zh 输入提示符颜色。
     */
    protected _promptColor: string;

    /**
     * @en The background color of the text, represented as a string.
     * @zh 文本背景颜色，以字符串表示。
     */
    protected _bgColor: string;

    /**
     * @en The border color of the text background, represented as a string.
     * @zh 文本边框背景颜色，以字符串表示。
     */
    protected _borderColor: string;

    /**
     * @en The default padding information.
     * [top padding, right padding, bottom padding, left padding] (in pixels).
     * @zh 默认边距信息
     * [上边距，右边距，下边距，左边距]（边距以像素为单位）。
     */
    protected _padding: number[];


    /**
     * @en Indicates whether the text field using this text format automatically wraps.
     * If the value of wordWrap is true, the text field automatically wraps; if the value is false, the text field does not automatically wrap.
     * @zh 表示使用此文本格式的文本字段是否自动换行。
     * 如果 wordWrap 的值为 true，则该文本字段自动换行；如果值为 false，则该文本字段不自动换行。
     */
    protected _wordWrap: boolean;

    /**
     * @internal
     * @en Specifies whether the text field is a password text field.
     * If the value of this property is true, the text field is considered a password text field and uses asterisks to hide the input characters instead of the actual characters. If false, the text field is not considered a password text field.
     * @zh 指定文本字段是否是密码文本字段。
     * 如果此属性的值为 true，则文本字段被视为密码文本字段，并使用星号而不是实际字符来隐藏输入的字符。如果为 false，则不会将文本字段视为密码文本字段。
     */
    protected _asPassword: boolean;

    protected _htmlParseOptions: HtmlParseOptions;

    protected _templateVars: Record<string, string>;

    /**
     * @en Indicates whether the text content has changed.
     * @zh 表示文本内容是否发生改变。
     */
    protected _isChanged: boolean;

    /**
     * @en Indicates the width of the text in pixels.
     * @zh 表示文本的宽度，以像素为单位。
     */
    protected _textWidth: number = 0;

    /**
     * @en Indicates the height of the text in pixels.
     * @zh 表示文本的高度，以像素为单位。
     */
    protected _textHeight: number = 0;
    protected _realFont: string;
    protected _bitmapFont: BitmapFont;
    protected _scrollPos: Point | null;
    protected _bgDrawCmd: DrawRectCmd;
    protected _html: boolean;
    protected _ubb: boolean;
    protected _lines: Array<ITextLine>;
    protected _elements: Array<HtmlElement>
    protected _objContainer: Sprite;
    protected _maxWidth: number;
    protected _hideText: boolean;
    private _updatingLayout: boolean;
    private _fontSizeScale: number;
    private _lineFill: boolean = false;
    private _singleLineAutoFill: boolean = false;
    private _lineFillRemainderPolicy: "ltr" | "rtl" = "ltr";

    /**
     * @internal
     * @en Whether to convert` \n `and `\t `in the string to functional characters.
     * @zh 是否将字符串中的`\n`,`\t`转换为实际功能的字符。
     */
    _parseEscapeChars: boolean;
    /**
     * An callback function for wrappers to do something after layout updated.
     */
    _onPostLayout: () => void;

    /**
     * @en Constructor method of Text.
     * @zh 文本的构造方法
     */
    constructor() {
        super();

        this._textStyle = new TextStyle();
        this._textStyle.fontSize = Config.defaultFontSize;
        this._text = "";
        this.font = "";
        this._elements = [];
        this._lines = [];
        this._padding = [0, 0, 0, 0];
        this._fontSizeScale = 1;
    }

    /**
     * @en Register a bitmap font.
     * @param name The name of the bitmap font.
     * @param bitmapFont The bitmap font file.
     * @zh 注册位图字体。
     * @param name 位图字体的名称。
     * @param bitmapFont 位图字体文件。
     */
    static registerBitmapFont(name: string, bitmapFont: BitmapFont): void {
        bitmapFont._addReference();
        Text._bitmapFonts[name] = bitmapFont;
    }

    /**
     * @en Remove a registered bitmap font file.
     * @param name The name of the bitmap font.
     * @param destroy Whether to destroy the specified font file. Default is true.
     * @zh 移除注册的位图字体文件。
     * @param name 位图字体的名称。
     * @param destroy 是否销毁指定的字体文件。默认为 true。
     */
    static unregisterBitmapFont(name: string, destroy: boolean = true): void {
        let font = Text._bitmapFonts[name];
        if (font) {
            font._removeReference();
            if (destroy) font.destroy();
            delete Text._bitmapFonts[name];
        }
    }

    /**
     * @en Resets the text to its initial state so that it can be reused, for example after being taken from an object pool.
     * @param refresh Whether to refresh the layout after resetting. Default is true.
     * @zh 将文本重置为初始状态，以便复用，例如从对象池中取出后使用。
     * @param refresh 重置后是否刷新排版。默认为 true。
     * @returns The text object itself.
     * @returns 文本对象本身。
     */
    reset(refresh: boolean = true): this {
        recoverLines(this._lines);
        HtmlElement.returnToPool(this._elements);

        if (this._objContainer) {
            this._objContainer.destroy();
            this._objContainer = null;
        }

        this._text = "";
        this._isChanged = false;
        this._textWidth = 0;
        this._textHeight = 0;
        this._fontSizeScale = 1;
        this._scrollPos = null;
        this._updatingLayout = false;
        this._bgDrawCmd = null;
        this._hideText = false;

        this._textStyle.reset();
        this._textStyle.fontSize = Config.defaultFontSize;
        this.font = "";

        this._overflow = Text.VISIBLE;
        this._wordWrap = false;
        this._maxWidth = 0;
        this._padding = [0, 0, 0, 0];
        this._html = false;
        this._ubb = false;
        this._templateVars = null;
        this._htmlParseOptions = null;
        this._asPassword = false;
        this._prompt = "";
        this._promptColor = null;
        this._bgColor = null;
        this._borderColor = null;
        this._singleCharRender = false;
        this._lineFill = false;
        this._singleLineAutoFill = false;
        this._lineFillRemainderPolicy = "ltr";
        this.ignoreLang = false;
        this._parseEscapeChars = false;
        this._onPostLayout = null;

        if (refresh)
            this.markChanged();

        return this;
    }

    /**
     * @en Destroy the text.
     * @param destroyChild Whether to destroy child nodes. Default is true.
     * @zh 销毁文本。
     * @param destroyChild 是否销毁子节点。默认为 true。
     */
    destroy(destroyChild: boolean = true): void {
        this.reset(false);

        super.destroy(destroyChild);
    }

    /**
     * @internal
     */
    _getBoundPointsM(ifRotate: boolean = false): any[] {
        var rec: Rectangle = Rectangle.TEMP;
        rec.setTo(0, 0, this.width, this.height);
        return rec._getBoundPoints();
    }

    /**
     * @en Get the scrollable visible window.
     * @param realSize Whether to use the real size of the image. Default is false.
     * @zh 获取滚动可视视窗。
     * @param realSize 是否使用图片的真实大小。默认为 false。
     */
    getGraphicBounds(realSize: boolean = false): Rectangle {
        var rec: Rectangle = Rectangle.TEMP;
        rec.setTo(0, 0, this.width, this.height);
        return rec;
    }

    /**
     * @internal
     */
    get_width(): number {
        if (this._isWidthSet) return this._width;
        return this.textWidth;
    }
    /**
     * @internal
     */
    _setWidth(value: number) {
        super._setWidth(value);
        if (!this._updatingLayout)
            this.markChanged();
        else
            this.drawBg();
    }

    /**
     * @internal
     */
    get_height(): number {
        if (this._isHeightSet) return this._height;
        return this.textHeight;
    }
    /**
     * @internal
     */
    _setHeight(value: number) {
        super._setHeight(value);
        if (!this._updatingLayout)
            this.markChanged();
        else
            this.drawBg();
    }

    /**
     * @en The width of the text in pixels.
     * @zh 文本的宽度，以像素为单位。
     */
    get textWidth(): number {
        this.typeset();
        return this._textWidth;
    }

    /**
     * @en The height of the text in pixels.
     * @zh 文本的高度，以像素为单位。
     */
    get textHeight(): number {
        this.typeset();
        return this._textHeight;
    }

    /**
     * @en The current content string of the text.
     * @zh 当前文本的内容字符串。
     */
    get text(): string {
        return this._text;
    }

    set text(value: string) {
        if (value == null)
            value = "";
        else if (typeof (value) !== "string")
            value = '' + value;

        if (!this.ignoreLang && Text.langPacks)
            value = Text.langPacks[value] || value;

        if (this._text != value) {
            this._text = value;
            this.markChanged();
            this.event(Event.CHANGE);
        }
    }

    /**
     * @deprecated 
     * @param text 文本
     */
    changeText(text: string): void {
        this.text = text;
    }

    /**
     * @en The font name of the text, represented as a string.
     * The default value is "Arial", which can be set through Config.defaultFont.
     * If the runtime system cannot find the specified font, it will render the text with the system default font, which may cause display anomalies. (Usually, it displays normally on computers, but may display abnormally on some mobile devices due to the lack of the set font.)
     * @zh 文本的字体名称，以字符串形式表示。
     * 默认值为："Arial"，可以通过Config.defaultFont设置默认字体。
     * 如果运行时系统找不到设定的字体，则用系统默认的字体渲染文字，从而导致显示异常。(通常电脑上显示正常，在一些移动端因缺少设置的字体而显示异常)。
     */
    get font(): string {
        return this._textStyle.font;
    }

    set font(value: string) {
        this._textStyle.font = value;
        if (!value) {
            value = Config.defaultFont;
            if (!value)
                value = "Arial";
        }

        this._realFont = value;
        this._bitmapFont = Text._bitmapFonts[value];

        if (this._bitmapFont) {
            if (this._text)
                this.markChanged();
        }
        else if (value && (Utils.getFileExtension(value) || value.startsWith("res://"))) {
            let t = value;
            let fontObj = ILaya.loader.getRes(value);
            if (!fontObj || fontObj.obsolute) {
                ILaya.loader.load(value).then(fontObj => {
                    if (!fontObj || this._realFont != t)
                        return;

                    if (fontObj instanceof BitmapFont)
                        this._bitmapFont = fontObj;
                    else
                        this._realFont = fontObj.family;
                    if (this._text)
                        this.markChanged();
                });
            }
            else {
                if (fontObj instanceof BitmapFont)
                    this._bitmapFont = fontObj;
                else
                    this._realFont = fontObj.family;
                if (this._text)
                    this.markChanged();
            }
        }
        else {
            this._realFont = (Browser.onIPhone ? (Config.fontFamilyMap[value] || value) : value);
            if (this._text)
                this.markChanged();
        }
    }

    /**
     * @en Specifies the font size of the text in pixels.
     * The default is 20 pixels, which can be set through Config.defaultFontSize.
     * @zh 指定文本的字体大小（以像素为单位）。
     * 默认为20像素，可以通过 Config.defaultFontSize 设置默认大小。
     */
    get fontSize(): number {
        return this._textStyle.fontSize;
    }

    set fontSize(value: number) {
        if (this._textStyle.fontSize != value) {
            this._textStyle.fontSize = value;
            this.markChanged();
        }
    }

    /**
     * @en Represents the color value of the text. The default color can be set through Text.defaultColor.
     * The default value is black.
     * @zh 表示文本的颜色值。可以通过 Text.defaultColor 设置默认颜色。
     * 默认值为黑色。
     */
    get color(): string {
        return this._textStyle.color;
    }

    set color(value: string) {
        this.set_color(value);
    }

    /**
     * @internal
     */
    set_color(value: string): void {
        if (this._textStyle.color != value) {
            this._textStyle.color = value;
            //如果仅仅更新颜色，无需重新排版
            if (!this._isChanged && this._graphics && this._elements.length == 0)
                this._graphics.replaceTextColor(this._textStyle.color);
            else
                this.markChanged();
        }
    }

    /**
     * @en Specifies whether the text is bold.
     * The default value is false, which means bold is not used. If the value is true, the text is bold.
     * @zh 指定文本是否为粗体字。
     * 默认值为 false，这意味着不使用粗体字。如果值为 true，则文本为粗体字。
     */
    get bold(): boolean {
        return this._textStyle.bold;
    }

    set bold(value: boolean) {
        if (this._textStyle.bold != value) {
            this._textStyle.bold = value;
            this.markChanged();
        }
    }

    /**
     * @en Indicates whether the text using this text format is italic.
     * The default value is false, which means italic is not used. If the value is true, the text is italic.
     * @zh 表示使用此文本格式的文本是否为斜体。
     * 默认值为 false，这意味着不使用斜体。如果值为 true，则文本为斜体。
     */
    get italic(): boolean {
        return this._textStyle.italic;
    }

    set italic(value: boolean) {
        if (this._textStyle.italic != value) {
            this._textStyle.italic = value;
            this.markChanged();
        }
    }

    /**
     * @en Represents the horizontal alignment of the text.
     * Possible values:
     * - "left": Left-aligned.
     * - "center": Center-aligned.
     * - "right": Right-aligned.
     * @zh 表示文本的水平显示方式。
     * 取值：
     * - "left"： 居左对齐显示。
     * - "center"： 居中对齐显示。
     * - "right"： 居右对齐显示。
     */
    get align(): string {
        return this._textStyle.align;
    }

    set align(value: string) {
        if (this._textStyle.align != value) {
            this._textStyle.align = value;
            this.markChanged();
        }
    }

    /**
     * @en Represents the vertical alignment of the text.
     * Possible values:
     * - "top": Top-aligned.
     * - "middle": Middle-aligned.
     * - "bottom": Bottom-aligned.
     * @zh 表示文本的垂直显示方式。
     * 取值：
     * - "top"： 居顶部对齐显示。
     * - "middle"： 居中对齐显示。
     * - "bottom"： 居底部对齐显示。
     */
    get valign(): string {
        return this._textStyle.valign;
    }

    set valign(value: string) {
        if (this._textStyle.valign != value) {
            this._textStyle.valign = value;
            this.markChanged();
        }
    }

    /**
     * @en Alignment of images and text in mixed content. Possible values are top, middle, bottom.
     * @zh 图文混排时图片和文字的对齐方式。可选值是 top, middle, bottom。
     */
    get alignItems(): string {
        return this._textStyle.alignItems;
    }

    set alignItems(value: string) {
        if (this._textStyle.alignItems != value) {
            this._textStyle.alignItems = value;
            this.markChanged();
        }
    }

    /**
     * @en Indicates whether the text automatically wraps, default is false.
     * If true, the text will automatically wrap; otherwise, it will not.
     * @zh 表示文本是否自动换行，默认为 false。
     * 若值为 true，则自动换行；否则不自动换行。
     */
    get wordWrap(): boolean {
        return this._wordWrap;
    }

    set wordWrap(value: boolean) {
        if (this._wordWrap != value) {
            this._wordWrap = value;
            this.markChanged();
        }
    }

    /**
     * @en Whether to fill the remaining width of a wrapped line after line-break adjustment.
     * @zh 在自动换行发生挪字调整后，是否补字间距以撑满该行剩余宽度。
     */
    get lineFill(): boolean {
        return this._lineFill;
    }

    set lineFill(value: boolean) {
        if (this._lineFill != value) {
            this._lineFill = value;
            this.markChanged();
        }
    }

    /**
     * @en Whether to automatically add spacing to fill a single line when width is explicitly set.
     * @zh 在显式设置宽度时，是否自动增加字间距以撑满单行。
     */
    get singleLineAutoFill(): boolean {
        return this._singleLineAutoFill;
    }

    set singleLineAutoFill(value: boolean) {
        if (this._singleLineAutoFill != value) {
            this._singleLineAutoFill = value;
            this.markChanged();
        }
    }

    /**
     * @en Remainder allocation policy for line fill.
     * @zh 行补空白时的余数分配策略。
     */
    get lineFillRemainderPolicy(): "ltr" | "rtl" {
        return this._lineFillRemainderPolicy;
    }

    set lineFillRemainderPolicy(value: "ltr" | "rtl") {
        value = value === "rtl" ? "rtl" : "ltr";
        if (this._lineFillRemainderPolicy != value) {
            this._lineFillRemainderPolicy = value;
            this.markChanged();
        }
    }

    /**
     * @en Vertical line spacing in pixels.
     * @zh 垂直行间距（以像素为单位）。
     */
    get leading(): number {
        return this._textStyle.leading;
    }

    set leading(value: number) {
        if (this._textStyle.leading != value) {
            this._textStyle.leading = value;
            this.markChanged();
        }
    }

    /**
     * @en Margin information.
     * Data format: [top margin, right margin, bottom margin, left margin] (margins in pixels).
     * @zh 边距信息。
     * 数据格式：[上边距，右边距，下边距，左边距]（边距以像素为单位）。
     */
    get padding(): number[] {
        return this._padding;
    }

    set padding(value: number[] | string) {
        if (typeof (value) == 'string') {
            let arr = value.split(",");
            this._padding.length = 0;
            for (let i = 0; i < 4; i++) {
                let v = parseFloat(arr[i]);
                if (isNaN(v))
                    v = 0;
                this._padding.push(v);
            }
        }
        else
            this._padding = value;
        this.markChanged();
    }

    /**
     * @en Text background color, represented as a string.
     * @zh 文本背景颜色，以字符串表示。
     */
    get bgColor(): string {
        return this._bgColor;
    }

    set bgColor(value: string) {
        this._bgColor = value;
        this.drawBg();
    }

    /**
     * @en Text border background color, represented as a string.
     * @zh 文本边框背景颜色，以字符串表示。
     */
    get borderColor(): string {
        return this._borderColor;
    }

    set borderColor(value: string) {
        this._borderColor = value;
        this.drawBg();
    }

    /**
     * @en Stroke width in pixels.
     * The default value is 0, which means no stroke.
     * @zh 描边宽度（以像素为单位）。
     * 默认值0，表示不描边。
     */
    get stroke(): number {
        return this._textStyle.stroke;
    }

    set stroke(value: number) {
        if (this._textStyle.stroke != value) {
            this._textStyle.stroke = value;
            this.markChanged();
        }
    }

    /**
     * @en Stroke color, represented as a string.
     * The default value is "#000000" (black).
     * @zh 描边颜色，以字符串表示。
     * 默认值为 "#000000"（黑色）。
     */
    get strokeColor(): string {
        return this._textStyle.strokeColor;
    }

    set strokeColor(value: string) {
        if (this._textStyle.strokeColor != value) {
            this._textStyle.strokeColor = value;
            this.markChanged();
        }
    }

    /**
     * @en Specifies the behavior when text exceeds the text area.
     * Values: visible, hidden, scroll, shrink, ellipsis.
     * Effects:
     * - visible: All text is visible regardless of text width and height constraints.
     * - hidden: Text exceeding width and height will be clipped, best for performance.
     * - scroll: Parts exceeding width and height are hidden, can be controlled by scrolling.
     * - shrink: Text size automatically adjusts to fit within the width and height.
     * - ellipsis: When text exceeds width and height, last few characters are replaced with ellipsis.
     * @zh 指定文本超出文本域后的行为。
     * 值为：可见visible、隐藏hidden、滚动scroll、自动收缩shrink、显示省略号ellipsis。
     * 作用：
     * - 可见：文本不受文本宽高约束全部可见。
     * - 隐藏：超过文本宽高就会被裁切掉，性能最好。
     * - 滚动：超出宽高的部分被隐藏，可以通过划动控制显示在宽高内区域。
     * - 自动收缩：文本会跟随宽高的大小而自动调整文本的大小，始终全部显示在文本宽高内。
     * - 显示省略号：当文本超出宽高后，未尾的几位字符会替换为省略号，表示当前文本还有未显示的内容。
     */
    get overflow(): string {
        return this._overflow;
    }

    set overflow(value: string) {
        if (this._overflow != value) {
            this._overflow = value;
            this.markChanged();
        }
    }

    /**
     * @en Whether to display underline.
     * @zh 是否显示下划线。
     */
    get underline(): boolean {
        return this._textStyle.underline;
    }

    set underline(value: boolean) {
        if (this._textStyle.underline != value) {
            this._textStyle.underline = value;
            this.markChanged();
        }
    }

    /**
     * @en The color of the underline. If null, it uses the font color.
     * @zh 下划线的颜色。如果为null，则使用字体颜色。
     */
    get underlineColor(): string {
        return this._textStyle.underlineColor;
    }

    set underlineColor(value: string) {
        if (this._textStyle.underlineColor != value) {
            this._textStyle.underlineColor = value;
            this.markChanged();
        }
    }

    get strikethrough(): boolean {
        return this._textStyle.strikethrough;
    }

    set strikethrough(value: boolean) {
        if (this._textStyle.strikethrough != value) {
            this._textStyle.strikethrough = value;
            this.markChanged();
        }
    }

    /**
     * 下划线的颜色，为null则使用字体颜色。
     */
    get strikethroughColor(): string {
        return this._textStyle.strikethroughColor;
    }

    set strikethroughColor(value: string) {
        if (this._textStyle.strikethroughColor != value) {
            this._textStyle.strikethroughColor = value;
            this.markChanged();
        }
    }


    /**
     * @en Whether single character rendering is enabled. Enable this if the text content changes frequently, such as an increasing number, to prevent inefficient use of cache.
     * @zh 是否启用单个字符渲染。如果Textd的内容一直改变，例如是一个增加的数字，就设置这个，防止无效占用缓存 
     */
    get singleCharRender(): boolean {
        return this._singleCharRender;
    }

    set singleCharRender(value: boolean) {
        this._singleCharRender = value;
    }

    /**
     * @en Whether rich text is enabled, supporting HTML syntax.
     * @zh 是否启用富文本，支持HTML语法。
     */
    get html(): boolean {
        return this._html;
    }

    set html(value: boolean) {
        if (this._html != value) {
            this._html = value;
            this.markChanged();
        }
    }

    /**
     * @en Whether UBB syntax parsing is enabled for text.
     * @zh 是否启用UBB语法解析文本。
     */
    get ubb(): boolean {
        return this._ubb;
    }

    set ubb(value: boolean) {
        if (this._ubb != value) {
            this._ubb = value;
            this.markChanged();
        }
    }

    /**
     * @en The maximum width allowed for text. When text reaches this width, it will automatically wrap. Set to 0 to disable this limit.
     * @zh 文本允许的最大宽度。当文本达到这个宽度时，将自动换行。设置为0则此限制不生效。
     */
    get maxWidth(): number {
        return this._maxWidth;
    }

    set maxWidth(value: number) {
        if (this._maxWidth != value) {
            this._maxWidth = value;
            this.markChanged();
        }
    }

    /**
     * @en Rich text HTML mode options.
     * @zh 富文本HTML模式选项。
     */
    get htmlParseOptions(): HtmlParseOptions {
        return this._htmlParseOptions;
    }

    set htmlParseOptions(value: HtmlParseOptions) {
        this._htmlParseOptions = value;
    }

    /**
     * @en Parse the template content.
     * @param template The template content.
     * @returns The template string with placeholders substituted by their corresponding values from _templateVars.
     * @zh 解析模板。
     * @param template 模板内容 
     * @returns 模板字符串，其中占位符由_templateVars中的相应值替换。
     */
    protected parseTemplate(template: string): string {
        let pos1: number = 0, pos2: number, pos3: number;
        let tag: string;
        let value: string;
        let result: string = "";
        while ((pos2 = template.indexOf("{", pos1)) != -1) {
            if (pos2 > 0 && template.charCodeAt(pos2 - 1) == 92)//\
            {
                result += template.substring(pos1, pos2 - 1);
                result += "{";
                pos1 = pos2 + 1;
                continue;
            }

            result += template.substring(pos1, pos2);
            pos1 = pos2;
            pos2 = template.indexOf("}", pos1);
            if (pos2 == -1)
                break;

            if (pos2 == pos1 + 1) {
                result += template.substring(pos1, pos1 + 2);
                pos1 = pos2 + 1;
                continue;
            }

            tag = template.substring(pos1 + 1, pos2);
            pos3 = tag.indexOf("=");
            if (pos3 != -1) {
                value = this._templateVars[tag.substring(0, pos3)];
                if (value == null)
                    result += tag.substring(pos3 + 1);
                else
                    result += value;
            }
            else {
                value = this._templateVars[tag];
                if (value != null)
                    result += value;
            }
            pos1 = pos2 + 1;
        }

        if (pos1 < template.length)
            result += template.substring(pos1);

        return result;
    }

    /**
     * @en Text Template
     * @zh 文本模板
     */
    public get templateVars(): Record<string, any> {
        return this._templateVars;
    }

    public set templateVars(value: Record<string, any> | boolean) {
        if (!this._templateVars && !value)
            return;

        if (value === true)
            this._templateVars = {};
        else if (value === false)
            this._templateVars = null;
        else
            this._templateVars = value;
        this.markChanged();
    }

    /**
     * @en Set the value of a template variable.
     * @param name The name of the template variable.
     * @param value The value to set.
     * @returns The current Text instance.
     * @zh 设置模板值。
     * @param name 模板名 
     * @param value 值
     * @returns 当前 Text 实例。
     */
    public setVar(name: string, value: any): Text {
        if (!this._templateVars)
            this._templateVars = {};
        this._templateVars[name] = value;
        this.markChanged();

        return this;
    }

    /**
     * @en The horizontal scroll amount.
     * Even if a value outside the scroll range is set, it will be automatically limited to the maximum possible value.
     * @zh 横向滚动量。
     * 即使设置超出滚动范围的值，也会被自动限制在可能的最大值处。
     */
    get scrollX(): number {
        if (!this._scrollPos) return 0;
        return this._scrollPos.x;
    }

    set scrollX(value: number) {
        this.typeset();
        if (!this._scrollPos) return;

        let maxScrollX = this.maxScrollX;
        value = value < 0 ? 0 : value;
        value = value > maxScrollX ? maxScrollX : value;

        this._scrollPos.x = value;
        this.renderText();
    }

    /**
     * @en The vertical scroll amount (in pixels).
     * Even if a value outside the scroll range is set, it will be automatically limited to the maximum possible value.
     * @zh 纵向滚动量（以像素为单位）。
     * 即使设置超出滚动范围的值，也会被自动限制在可能的最大值处。
     */
    get scrollY(): number {
        if (!this._scrollPos) return 0;
        return this._scrollPos.y;
    }

    set scrollY(value: number) {
        this.typeset();
        if (!this._scrollPos) return;

        let maxScrollY = this.maxScrollY;
        value = value < 0 ? 0 : value;
        value = value > maxScrollY ? maxScrollY : value;

        this._scrollPos.y = value;
        this.renderText();
    }

    /**
     * @en The maximum horizontal scrollable value.
     * @zh 横向可滚动的最大值。
     */
    get maxScrollX(): number {
        let r = this.textWidth - this._width;
        return r < 0 ? 0 : r;
    }

    /**
     * @en The maximum vertical scrollable value.
     * @zh 纵向可滚动的最大值。
     */
    get maxScrollY(): number {
        let r = this.textHeight - this._height;
        return r < 0 ? 0 : r;
    }

    /**
     * @en The text line information.
     * @zh 文字行信息。
     */
    get lines(): ReadonlyArray<ITextLine> {
        this.typeset();
        return this._lines;
    }

    /**
     * @internal
     */
    protected markChanged() {
        if (!this._isChanged) {
            this._isChanged = true;
            ILaya.systemTimer.callLater(this, this._typeset);
        }
    }

    /**
     * @en Typeset the text.
     * @zh 排版文本。
     */
    typeset() {
        this._isChanged && ILaya.systemTimer.runCallLater(this, this._typeset);
    }

    /**
     * @en Refresh the layout with a delay.
     * @zh 延迟刷新排版。
     */
    refreshLayout() {
        ILaya.systemTimer.callLater(this, this.doLayout);
    }

    /**
     * @en The object container.
     * @zh 对象容器。
     */
    get objContainer(): Sprite {
        if (!this._objContainer) {
            this._objContainer = new Sprite();
            this._objContainer.hideFlags |= HideFlags.HideAndDontSave;
            this.addChild(this._objContainer);
        }
        return this._objContainer;
    }

    /**
     * 排版文本。
     * 进行宽高计算，渲染、重绘文本。
     */
    protected _typeset(): void {
        this._isChanged = false;
        if (this._hideText || this._destroyed)
            return;

        //先回收旧排版命令，断开cmd对HtmlObject的引用，再回收元素。
        //否则HtmlElement.reset()中的obj.release()会把仍被_lines引用的对象置空并放回对象池，
        //当排版中途提前返回或重入时，renderText就会访问到element为null的对象。
        recoverLines(this._lines);
        HtmlElement.returnToPool(this._elements);
        if (this._objContainer)
            this._objContainer.removeChildren();

        let text = this._text;
        let isPrompt: boolean;
        if (!text && this._prompt) {
            text = this._prompt;
            isPrompt = true;
        }

        if (!text) {
            if (this._bgDrawCmd)
                this.graphics.removeCmd(this._bgDrawCmd);
            this.graphics.clear(true);
            this.drawBg();

            this._textWidth = this._textHeight = 0;
            this._scrollPos = null;
            if (this._onPostLayout) {
                this._updatingLayout = true;
                this._onPostLayout();
                this._updatingLayout = false;
            }
            return;
        }

        let html = this._html;
        text = text.replace(normalizeCR, "\n");
        if (this._parseEscapeChars)
            text = text.replace(escapeCharsPattern, getReplaceStr);
        if (!isPrompt && this._templateVars)
            text = this.parseTemplate(text);

        if (this._ubb) {
            text = UBBParser.defaultParser.parse(text);
            html = true;
        }
        if (!isPrompt && this._asPassword)
            text = Text._passwordChar.repeat(text.length);

        let saveColor: string;
        if (isPrompt) {
            saveColor = this._textStyle.color;
            this._textStyle.color = this._promptColor;
        }
        if (html)
            HtmlParser.defaultParser.parse(text, this._textStyle, this._elements, this._htmlParseOptions);
        else {
            let ele = HtmlElement.getFromPool(HtmlElementType.Text);
            Object.assign(ele.style, this._textStyle);
            ele.text = text;
            this._elements.push(ele);
        }
        if (isPrompt)
            this._textStyle.color = saveColor;

        this.doLayout();
    }

    /**
     * @en Analyze text wrapping.
     * @zh 分析文本换行。
     */
    protected doLayout(): void {
        if (this._destroyed)
            return;

        this._updatingLayout = true;
        this._fontSizeScale = 1;

        let wordWrap = this._wordWrap || this._overflow == Text.ELLIPSIS;
        let noBreakWord = this._wordWrap;
        let padding = this._padding;
        let rectWidth: number;
        if (this._isWidthSet)
            rectWidth = this._width - padding[3] - padding[1];
        else
            rectWidth = Number.MAX_VALUE;
        if (this._maxWidth > 0) {
            let m = this._maxWidth - padding[3] - padding[1];
            if (!wordWrap || m < rectWidth)
                rectWidth = m;
            wordWrap = true;
        }
        let rectHeight = this._isHeightSet ? (this._height - padding[0] - padding[2]) : Number.MAX_VALUE;
        let bfont = this._bitmapFont;
        let alignItems = this._textStyle.alignItems == "middle" ? 1 : (this._textStyle.alignItems == "bottom" ? 2 : 0);
        let enablePunctuationLineFill = this._lineFill && wordWrap && this._overflow != Text.SHRINK;
        let enableSingleLineAutoFill = this._singleLineAutoFill && !this._wordWrap && this._isWidthSet
            && this._overflow != Text.SHRINK;
        let enableLineFill = enablePunctuationLineFill || enableSingleLineAutoFill;

        let lineX: number, lineY: number;
        let curLine: ITextLine;
        let lastCmd: ITextCmd;
        let charWidth: number, charHeight: number;
        let fontSize: number;
        let ctxFont: string;

        let getTextWidth = (text: string) => {
            if (bfont)
                return bfont.getTextWidth(text, fontSize);
            else {
                let ret = Browser.context.measureText(text);
                return ret ? ret.width : 100;
            }
        };

        let getTextWidth2 = (text: string, font: string, fontSize: number) => {
            if (bfont) {
                return bfont.getTextWidth(text, fontSize);
            }
            else {
                let t = Browser.context.font;
                Browser.context.font = font;
                let ret = Browser.context.measureText(text);
                Browser.context.font = t;
                return ret ? ret.width : 100;
            }
        };

        let getLastSplitChar = (text: string) => {
            let arrCh = Text.splitStr(text);
            return arrCh.length > 0 ? arrCh[arrCh.length - 1] : null;
        };

        let getLineWidth = (line: ITextLine) => {
            let width = 0;
            let cmd = line.cmd;
            while (cmd) {
                width += cmd.width;
                cmd = cmd.next;
            }
            return width;
        };

        let getCmdChainWidth = (cmd: ITextCmd) => {
            let width = 0;
            while (cmd) {
                width += cmd.width;
                cmd = cmd.next;
            }
            return width;
        };

        let getMovedWidthFromSplit = (cmd: ITextCmd, pos: number) => {
            let width = getCmdChainWidth(cmd.next);
            if (cmd.wt && pos < cmd.wt.text.length) {
                let text = cmd.wt.text.substring(pos);
                if (text.length > 0)
                    width += getTextWidth2(text, cmd.ctxFont, cmd.fontSize);
            }
            return width;
        };

        let recordLineFillWidth = (width: number) => {
            if (!enablePunctuationLineFill || width <= 0 || !curLine)
                return;

            curLine.fillWidth += width;
        };

        let applyTextCmdText = (cmd: ITextCmd, source: ITextCmd, text: string, width?: number) => {
            if (!cmd.wt)
                cmd.wt = new WordText();

            cmd.obj = null;
            cmd.wt.setText(text);
            cmd.wt.splitRender = this._singleCharRender;
            cmd.style = source.style;
            cmd.ctxFont = source.ctxFont;
            cmd.fontSize = source.fontSize;
            if (width == null)
                width = getTextWidth2(text, cmd.ctxFont, cmd.fontSize);
            cmd.width = cmd.wt.width = width;
            cmd.height = source.height;
            cmd.y = source.y;
            cmd.next = null;
            cmd.prev = null;
            cmd.linkEnd = false;
        };

        let splitLineTextCmds = (line: ITextLine, gapExtras: number[]) => {
            let cmd = line.cmd;
            let newHead: ITextCmd = null;
            let newLast: ITextCmd = null;
            let prevTextTail: ITextCmd = null;
            let x = 0;
            let gapIndex = 0;

            while (cmd) {
                let next = cmd.next;
                if (cmd.obj || !cmd.wt || cmd.wt.text.length == 0) {
                    cmd.x = x;
                    cmd.prev = newLast;
                    cmd.next = null;
                    if (newLast)
                        newLast.next = cmd;
                    else
                        newHead = cmd;
                    newLast = cmd;
                    x += cmd.width;
                    prevTextTail = null;
                }
                else {
                    let arrCh = Text.splitStr(cmd.wt.text);
                    let source: ITextCmd = cmd;
                    let sourceLinkEnd = cmd.linkEnd;
                    let charWidths: number[] = [];

                    if (arrCh.length > 1) {
                        let prefixText = "";
                        let prefixWidth = 0;
                        for (let i = 0, n = arrCh.length; i < n; i++) {
                            let charWidth: number;
                            if (i == n - 1) {
                                // 最后一个字符直接吸收剩余宽度，避免整串拆字后累计宽度超过原命令宽度。
                                charWidth = Math.max(0, source.width - prefixWidth);
                            }
                            else {
                                prefixText += arrCh[i];
                                let measuredWidth = getTextWidth2(prefixText, source.ctxFont, source.fontSize);
                                charWidth = Math.max(0, measuredWidth - prefixWidth);
                                prefixWidth = measuredWidth;
                            }
                            charWidths.push(charWidth);
                        }
                    }

                    if (prevTextTail) {
                        let extra = gapExtras[gapIndex++];
                        if (extra > 0) {
                            prevTextTail.width += extra;
                            x += extra;
                        }
                    }

                    for (let i = 0, n = arrCh.length; i < n; i++) {
                        let charCmd = i == 0 ? cmd : (cmdPool.length > 0 ? cmdPool.pop() : <any>{});
                        applyTextCmdText(charCmd, source, arrCh[i], charWidths[i] ?? source.width);
                        charCmd.x = x;
                        charCmd.linkEnd = i == n - 1 ? sourceLinkEnd : false;
                        charCmd.prev = newLast;
                        if (newLast)
                            newLast.next = charCmd;
                        else
                            newHead = charCmd;
                        newLast = charCmd;

                        if (i < n - 1) {
                            let extra = gapExtras[gapIndex++];
                            if (extra > 0)
                                charCmd.width += extra;
                        }

                        // 这里按真实宽度累计，避免字符级 rounding 误差压到最后一个字上。
                        x += charCmd.width;
                    }

                    prevTextTail = newLast;
                }

                cmd = next;
            }

            if (newLast)
                newLast.next = null;
            if (newHead)
                newHead.prev = null;
            line.cmd = newHead;
        };

        let applyLineFill = (line: ITextLine, lineWidth: number) => {
            line.gapCount = 0;
            line.appliedFillWidth = 0;
            if (!enableLineFill || line.fillWidth <= 0) {
                return lineWidth;
            }

            let maxFillWidth = Math.floor(Math.max(0, rectWidth - lineWidth - 1));
            let fillWidth = Math.min(Math.floor(line.fillWidth), maxFillWidth);
            if (fillWidth <= 0) {
                return lineWidth;
            }

            let cmd = line.cmd;
            let prevTextCmd: ITextCmd = null;
            while (cmd) {
                if (!cmd.obj && cmd.wt && cmd.wt.text.length > 0) {
                    let charCount = Text.splitStr(cmd.wt.text).length;
                    if (charCount > 0) {
                        if (prevTextCmd)
                            line.gapCount++;
                        if (charCount > 1)
                            line.gapCount += charCount - 1;
                        prevTextCmd = cmd;
                    }
                }
                else {
                    prevTextCmd = null;
                }

                cmd = cmd.next;
            }

            if (line.gapCount == 0) {
                return lineWidth;
            }

            let base = Math.floor(fillWidth / line.gapCount);
            let rem = fillWidth % line.gapCount;
            let gapExtras = new Array<number>(line.gapCount).fill(base);
            if (rem > 0) {
                if (this._lineFillRemainderPolicy === "rtl") {
                    for (let i = line.gapCount - rem; i < line.gapCount; i++)
                        gapExtras[i] += 1;
                }
                else {
                    for (let i = 0; i < rem; i++)
                        gapExtras[i] += 1;
                }
            }

            splitLineTextCmds(line, gapExtras);

            line.appliedFillWidth = fillWidth;
            return getLineWidth(line);
        };

        let applyLineFillToLines = () => {
            if (!enableLineFill)
                return;

            if (enableSingleLineAutoFill && this._lines.length == 1) {
                let line = this._lines[0];
                // 单行自动撑满只在显式宽度且最终仍为单行时生效。
                line.fillWidth = Math.max(line.fillWidth, Math.max(0, rectWidth - getLineWidth(line)));
            }

            for (let i = 0, n = this._lines.length; i < n; i++) {
                let line = this._lines[i];
                // `addLine()` 缓存的宽度可能还是换行中间态，HTML 分段或跨 cmd 挪字后要按最终链表重算。
                let actualWidth = getLineWidth(line);
                if (enablePunctuationLineFill && line.softWrap) {
                    let targetFillWidth = Math.max(0, rectWidth - actualWidth);
                    line.fillWidth = Math.max(line.fillWidth, targetFillWidth);
                }
                if (actualWidth != line.width)
                    line.width = Math.round(actualWidth);
                line.width = Math.round(applyLineFill(line, actualWidth));
            }
        };

        let applySingleLineAutoFillToFinalLine = () => {
            if (!enableSingleLineAutoFill || this._lines.length != 1)
                return;

            let line = this._lines[0];
            if (line.appliedFillWidth > 0)
                return;

            let actualWidth = getLineWidth(line);
            if (actualWidth != line.width)
                line.width = Math.round(actualWidth);

            line.fillWidth = Math.max(line.fillWidth, Math.max(0, rectWidth - actualWidth));
            let filledWidth = applyLineFill(line, actualWidth);
            if (filledWidth != actualWidth) {
                line.width = Math.round(filledWidth);
                calcTextSize();
            }
        };

        let buildLines = (text: string, style: TextStyle) => {
            fontSize = Math.floor(style.fontSize * this._fontSizeScale);
            if (fontSize == 0)
                fontSize = 1;

            if (bfont) {
                charWidth = bfont.getMaxWidth(fontSize);
                charHeight = bfont.getMaxHeight(fontSize);
            } else {
                Browser.context.font = ctxFont = (style.italic ? "italic " : "") + (style.bold ? "bold " : "") + fontSize + "px " + this._realFont;
                let mr: any = Browser.context.measureText(Text._testWord);

                if (mr) {
                    charWidth = mr.width;
                    charHeight = Math.ceil(mr.height || fontSize);
                }
                else {
                    charWidth = 100;
                    charHeight = fontSize;
                }
            }

            let lines = text.split("\n");
            if (wordWrap) {
                for (let i = 0, n = lines.length; i < n; i++) {
                    let line = lines[i];
                    if (line.length > 0)
                        wrapText(line, style);
                    if (i != n - 1) {
                        addLine();
                    }
                }
            }
            else {
                for (let i = 0, n = lines.length; i < n; i++) {
                    let line = lines[i];
                    if (line.length > 0)
                        addCmd(line, style, null);
                    if (i != n - 1) {
                        addLine();
                    }
                }
            }
        };

        let addCmd = (target: string | IHtmlObject, style: TextStyle, width?: number) => {
            let cmd: ITextCmd = cmdPool.length > 0 ? cmdPool.pop() : <any>{};
            cmd.x = lineX;
            cmd.y = lineY;
            if (typeof (target) === "string") {
                if (!width)
                    width = getTextWidth(target);
                if (!cmd.wt)
                    cmd.wt = new WordText();
                cmd.wt.setText(target);
                cmd.wt.width = width;
                cmd.wt.splitRender = this._singleCharRender;
                cmd.ctxFont = ctxFont;
                cmd.fontSize = fontSize;
                cmd.width = width;
                cmd.height = charHeight;
            }
            else {
                cmd.obj = target;
                cmd.width = target.width;
                cmd.height = target.height;
                if (target.width > 0) {
                    cmd.x++;
                    cmd.width += 2;
                }
            }
            cmd.style = style;
            cmd.linkEnd = false;
            cmd.next = null;
            cmd.prev = lastCmd;
            lineX += Math.round(cmd.width);

            if (lastCmd)
                lastCmd.next = cmd;
            else
                curLine.cmd = cmd;
            lastCmd = cmd;
        };

        let moveCmds = (cmd: ITextCmd) => {
            while (cmd.linkEnd && cmd.next) { //跳过空链接的结束符
                cmd = cmd.next;
            }
            if (!cmd)
                return;

            cmd.prev.next = null;
            while (cmd) {
                let next = cmd.next;
                cmd.x = lineX;
                cmd.y = lineY;
                cmd.next = null;
                cmd.prev = lastCmd;
                lineX += Math.round(cmd.width);

                if (lastCmd)
                    lastCmd.next = cmd;
                else
                    curLine.cmd = cmd;
                lastCmd = cmd;
                cmd = next;
            }
        };

        let splitCmd = (cmd: ITextCmd, pos: number) => {
            const arrCh = Text.splitStr(cmd.wt.text);
            let text = "";
            for (let index = 0; index < arrCh.length; index++) {
                const ch = arrCh[index];
                const tmp = text + ch;
                if (tmp.length > pos) {
                    break;
                }
                text = tmp;
            }
            pos = text.length;
            if (pos == 0)
                return false;

            let str = cmd.wt.text.substring(pos);

            cmd.wt.setText(cmd.wt.text.substring(0, pos));
            cmd.width = cmd.wt.width = getTextWidth2(cmd.wt.text, cmd.ctxFont, cmd.fontSize);

            let cmd2: ITextCmd = cmdPool.length > 0 ? cmdPool.pop() : <any>{};
            if (!cmd2.wt)
                cmd2.wt = new WordText();
            cmd2.wt.setText(str);
            cmd2.style = cmd.style;
            cmd2.ctxFont = cmd.ctxFont;
            cmd2.fontSize = cmd.fontSize;
            cmd2.width = cmd2.wt.width = getTextWidth2(str, cmd.ctxFont, cmd.fontSize);
            cmd2.height = cmd.height;

            cmd2.next = cmd.next;
            cmd2.prev = cmd;
            cmd.next = cmd2;

            return true;
        };

        let markCurrentLineSoftWrap = () => {
            if (curLine)
                curLine.softWrap = true;
        };

        let addLine = (last?: boolean) => {
            lineX = 0;
            if (curLine) {
                //计算行高
                let lineHeight = 0;
                let lineWidth = 0;
                let cmd = curLine.cmd;
                while (cmd) {
                    if (cmd.height > lineHeight) lineHeight = cmd.height;
                    lineWidth += cmd.width;
                    cmd = cmd.next;
                }

                //调整元素y位置
                cmd = curLine.cmd;
                while (cmd) {
                    if (alignItems == 1)
                        cmd.y = Math.floor((lineHeight - cmd.height) * 0.5);
                    else if (alignItems == 2)
                        cmd.y = Math.floor((lineHeight - cmd.height));
                    else
                        cmd.y = 0;
                    cmd = cmd.next;
                }

                if (lineHeight == 0)
                    lineHeight = charHeight;
                lineHeight++; //预留一个像素用来放下划线

                curLine.height = lineHeight;
                curLine.width = Math.round(lineWidth);

                lineY += curLine.height + Math.floor(this._textStyle.leading * this._fontSizeScale);
            }

            if (last)
                return null;

            curLine = linePool.length > 0 ? linePool.pop() : <any>{};
            curLine.x = 0;
            curLine.y = lineY;
            curLine.fillWidth = 0;
            curLine.gapCount = 0;
            curLine.appliedFillWidth = 0;
            curLine.softWrap = false;
            this._lines.push(curLine);
            lastCmd = null;

            return curLine;
        };

        let wrapText = (text: string, style: TextStyle) => {
            let remainWidth = Math.max(0, rectWidth - lineX);

            let tw = getTextWidth(text);
            //优化1，如果一行小于宽度，则直接跳过遍历
            if (tw <= remainWidth) {
                addCmd(text, style, tw);
                return;
            }

            let maybeIndex = 0;
            let wordWidth = 0;
            let startIndex = 0;
            let isPunc: boolean;
            const arrCh = Text.splitStr(text);
            const chNum = arrCh.length;
            for (let j = maybeIndex; j < chNum; j++) {
                let cc = arrCh[j];
                tw = getTextWidth(cc);
                wordWidth += tw;

                if (wordWidth <= remainWidth || j === startIndex && lineX === 0) { //一行如果连一个字符都放不下，强制放一个
                    continue;
                }

                let arrPartCh = arrCh.slice(startIndex, j);
                let part = arrPartCh.join("");
                wordWidth -= tw;

                let ccode = cc.charCodeAt(0);
                //如果换行位置是字母或标点符号，需要向前查找单词的边界，避免单词被拆开
                //如果是标点符号，还需要保证不在行首
                if (noBreakWord && ((ccode >= 65 && ccode <= 90) || (ccode >= 97 && ccode <= 122) //英文字符
                    || (ccode >= 48 && ccode <= 57) // 0-9
                    || (isPunc = Text.punctuationChars.includes(ccode)))) {
                    let wb = getWordBoundaryIndex(part, cc);
                    if (wb > 0) { //边界在文本中间
                        if (wb > part.length - maxWordLength) { //限制字符个数，超过的不看做一个单词
                            if (isPunc) {
                                let movedText = part.substring(wb);
                                let movedWidth = 0;
                                if (movedText.length > 0)
                                    movedWidth += getTextWidth(movedText);
                                recordLineFillWidth(movedWidth);
                            }
                            j = startIndex + wb;
                            part = part.substring(0, wb);
                            wordWidth = null; //part指向的字符串已改变，wordWidth无效
                            tw = null; //j指向的字符已改变，tw无效
                        }
                        //else 做默认处理即可
                    }
                    else if (wb != null && lastCmd != null) { //未找到边界，还需要向前面的元素查找
                        let cmd = lastCmd;
                        let totalLen = part.length;
                        let newLine = false;
                        while (cmd) {
                            if (cmd.width > 0) {
                                if (cmd.obj != null)
                                    break;

                                let cmdBoundary = getWordBoundaryIndex(cmd.wt.text, cc);
                                let textLen = cmd.wt.text.length;
                                if (cmdBoundary == null) { //边界就在文本的末尾
                                    let lastCmdChar = getLastSplitChar(cmd.wt.text);
                                    let forbidLineEnd = totalLen == 0 && lastCmdChar != null && Text.lineEndForbiddenChars.includes(lastCmdChar.charCodeAt(0));
                                    if (forbidLineEnd) {
                                        if (textLen > 1)
                                            recordLineFillWidth(getMovedWidthFromSplit(cmd, textLen - 1));
                                        else if (cmd.x > 0)
                                            recordLineFillWidth(getMovedWidthFromSplit(cmd, 0));
                                    }
                                    else if (isPunc && totalLen == 0) {
                                        if (textLen > 1)
                                            recordLineFillWidth(getMovedWidthFromSplit(cmd, textLen - 1));
                                        else if (cmd.x > 0)
                                            recordLineFillWidth(getMovedWidthFromSplit(cmd, 0));
                                    }
                                    markCurrentLineSoftWrap();
                                    addLine();
                                    if (forbidLineEnd) { //再次检查禁排行尾符号不能留在上一行末尾
                                        if (splitCmd(cmd, textLen - 1)) //将最后一个字符移到下一行
                                            moveCmds(cmd.next);
                                        else if (cmd.x > 0) //如果命令不在行首，整个命令移到下一行
                                            moveCmds(cmd);
                                    }
                                    else if (isPunc && totalLen == 0) { //再次检查标点符号不能在行首
                                        if (splitCmd(cmd, textLen - 1)) //将最后一个字符移到下一行
                                            moveCmds(cmd.next);
                                        else if (cmd.x > 0) //如果命令不在行首，整个命令移到下一行
                                            moveCmds(cmd);
                                    }
                                    else if (cmd.next != null)
                                        moveCmds(cmd.next);

                                    newLine = true;
                                    break;
                                }
                                else if (cmdBoundary > 0) {
                                    if (cmdBoundary > textLen - (maxWordLength - totalLen)) { //限制字符个数，超过的不看做一个单词
                                        if (isPunc && totalLen == 0)
                                            recordLineFillWidth(getMovedWidthFromSplit(cmd, cmdBoundary));
                                        markCurrentLineSoftWrap();
                                        addLine();
                                        splitCmd(cmd, cmdBoundary);
                                        moveCmds(cmd.next);

                                        newLine = true;
                                    }
                                    break;
                                }
                                else {
                                    totalLen += textLen; // 继续向前
                                    if (totalLen >= maxWordLength)
                                        break;
                                }
                            }
                            cmd = cmd.prev;
                        }

                        if (newLine) {
                            remainWidth = rectWidth - lineX;
                            if (wordWidth + tw < remainWidth) {
                                wordWidth += tw;
                                continue; //然后继续下一字符即可
                            }
                            //else j对应的字符也放不下了，那么和默认处理逻辑是一样的
                        }
                    }
                    else { //边界就在文本的末尾
                        if (isPunc) { //标点符号不允许在行首
                            let b = 1;
                            if (j - b > startIndex || lineX > 0) { //这里有个边界判断，如果只剩一个字符了，并且在行头，就不能移动了
                                let movedChar = arrCh[j - b];
                                j -= b; //回退一个字符
                                let movedWidth = 0;
                                if (movedChar)
                                    movedWidth += getTextWidth(movedChar);
                                recordLineFillWidth(movedWidth);
                                arrPartCh = arrCh.slice(startIndex, j);
                                part = arrPartCh.join("");
                                wordWidth = null; //part指向的字符串已改变，wordWidth无效
                                tw = null; //j指向的字符已改变，tw无效
                            }
                        }
                        //else 做默认处理即可
                    }
                }

                let tailChar = part.length > 0 ? getLastSplitChar(part) : null;
                if (tailChar && Text.lineEndForbiddenChars.includes(tailChar.charCodeAt(0))) {
                    let b = 1;
                    if (j - b > startIndex || lineX > 0) {
                        j -= b; //回退一个禁排行尾字符
                        recordLineFillWidth(getTextWidth(tailChar));
                        arrPartCh = arrCh.slice(startIndex, j);
                        part = arrPartCh.join("");
                        wordWidth = null; //part指向的字符串已改变，wordWidth无效
                        tw = null; //j指向的字符已改变，tw无效
                    }
                }

                if (part.length > 0)
                    addCmd(part, style, wordWidth);
                markCurrentLineSoftWrap();
                addLine();

                startIndex = j;
                remainWidth = rectWidth;
                wordWidth = null;

                if (maybeIndex > 1)
                    j += maybeIndex - 1;
                else if (tw != null) { //一个优化，如果是单字符遍历，而且j还是指向当前字符，那么直接用tw就行
                    wordWidth = tw;
                }

                if (wordWidth == null && j < chNum - 1) {
                    const arrTmpCh = arrCh.slice(startIndex, j + 1);
                    const tmpText = arrTmpCh.join("");
                    wordWidth = getTextWidth(tmpText);
                }
            }

            const arrLastCh = arrCh.slice(startIndex, chNum);
            const lastText = arrLastCh.join("");
            addCmd(lastText, style);
        };

        let calcTextSize = () => {
            let nw: number = 0, nh: number = 0;
            for (let line of this._lines) {
                if (line.width > nw)
                    nw = line.width;
            }
            if (nw > 0)
                nw += padding[1] + padding[3];
            this._textWidth = nw;

            let lastLine = this._lines[this._lines.length - 1];
            if (lastLine)
                nh = lastLine.y + lastLine.height;
            if (nh > 0)
                nh += padding[0] + padding[2];
            this._textHeight = nh;
        };

        let run = () => {
            lineX = lineY = charWidth = charHeight = 0;
            curLine = null;
            lastCmd = null;

            recoverLines(this._lines);
            addLine();

            let elements = this._elements;
            for (let i = 0, n = elements.length; i < n; i++) {
                let ele = elements[i];
                if (ele.type == HtmlElementType.Text) {
                    buildLines(ele.text, ele.style);
                }
                else if (ele.type == HtmlElementType.LinkEnd) {
                    if (lastCmd)
                        lastCmd.linkEnd = true;
                }
                else {
                    let htmlObj = ele.obj;
                    if (!htmlObj) {
                        let cls = HtmlParser.classMap[ele.type];
                        if (cls) {
                            htmlObj = Pool.createByClass(cls);
                            htmlObj.create(this, ele);
                            ele.obj = htmlObj;
                        }
                    }

                    if (htmlObj) {
                        if (wordWrap) {
                            let remainWidth = rectWidth - lineX;
                            if (htmlObj.width > 0 && remainWidth < htmlObj.width + 1) {
                                if (lineX > 0) { //如果已经是开始位置了，就算放不下也不换行
                                    markCurrentLineSoftWrap();
                                    addLine();
                                }
                            }
                        }
                        addCmd(htmlObj, ele.style);
                    }
                }
            }

            addLine(true);
            applyLineFillToLines();
            calcTextSize();
        };

        run();

        if (this._overflow == Text.SHRINK) {
            if (this._lines.length > 1 && this._textHeight > rectHeight) {
                //多行的情况，涉及到自动换行，得用二分法查找最合适的比例，会消耗多一点计算资源
                let low = 0;
                let high = this._textStyle.fontSize;

                //先尝试猜测一个比例
                this._fontSizeScale = Math.sqrt(rectHeight / this._textHeight);
                let cur = Math.floor(this._fontSizeScale * this._textStyle.fontSize);

                while (true) {
                    run();

                    if (this._textWidth > rectWidth || this._textHeight > rectHeight)
                        high = cur;
                    else
                        low = cur;
                    if (high - low > 1 || high != low && cur == high) {
                        cur = low + (high - low) / 2;
                        this._fontSizeScale = cur / this._textStyle.fontSize;
                    }
                    else
                        break;
                }
            }
            else if (this._textWidth > rectWidth) {
                this._fontSizeScale = rectWidth / this._textWidth;

                run();

                if (this._textWidth > rectWidth) //如果还超出，缩小一点再来一次
                {
                    let size = Math.floor(this._textStyle.fontSize * this._fontSizeScale);
                    size--;
                    this._fontSizeScale = size / this._textStyle.fontSize;

                    run();
                }
            }
        }
        else if (this._overflow == Text.ELLIPSIS
            && (this._textWidth > rectWidth || this._textHeight > rectHeight || !this._wordWrap && this._lines.length > 1)) {
            //删掉超出的行
            let i: number;
            if (!this._wordWrap && this._lines.length > 1)
                i = 1;
            else {
                i = this._lines.findIndex(line => line.y + line.height > rectHeight);
                if (i == 0) i = 1;
            }
            let linesDeleted = false;
            if (i != -1 && this._lines.length > i) {
                recoverLines(this._lines.splice(i, this._lines.length - i), true);
                linesDeleted = true;
            }

            //在最后一行加省略号
            curLine = this._lines[this._lines.length - 1];
            let cmd = curLine.cmd;
            let next: ITextCmd;
            let textCmd: ITextCmd;
            let done = false;
            while (cmd) {
                next = cmd.next;
                if (!cmd.obj)
                    textCmd = cmd;

                if (done) {
                    cleanCmd(cmd, true);
                    cmdPool.push(cmd);
                }
                else if ((!next && linesDeleted) || cmd.x + cmd.width > rectWidth - 10) { //10用来放省略号
                    if (cmd.obj) { //如果最后是个图片，那就删除图片，换成省略号
                        cleanCmd(cmd, true);

                        cmd.wt = new WordText();
                        cmd.wt.setText(ellipsisStr);
                        if (textCmd) {
                            cmd.ctxFont = textCmd.ctxFont;
                            cmd.fontSize = textCmd.fontSize;
                            cmd.height = textCmd.height;
                            cmd.style = textCmd.style;
                        }
                        else {
                            cmd.ctxFont = ctxFont;
                            cmd.fontSize = fontSize;
                            cmd.height = charHeight;
                            cmd.style = this._textStyle;
                        }
                        cmd.wt.splitRender = this._singleCharRender;
                    }
                    else {
                        let space = cmd.x + cmd.width - rectWidth;
                        let remove = space < 5 ? 2 : space < 10 ? 1 : 0; //视剩余空间删减字符数量
                        let min = cmd === curLine.cmd ? 1 : 0; //如果是这行的第一个元素，则至少保留一个字符
                        const arrLineCh = Text.splitStr(cmd.wt.text);
                        let i = arrLineCh.length;
                        while (i > min && remove > 0) {
                            arrLineCh.pop();
                            i--;
                            remove--;
                        }
                        cmd.wt.setText(arrLineCh.join("") + ellipsisStr);
                    }
                    cmd.width = cmd.wt.width = getTextWidth2(cmd.wt.text, cmd.ctxFont, cmd.fontSize);
                    cmd.next = null;
                    done = true;
                    addLine(true);//重新计算最后一行行高
                }

                cmd = next;
            }

            if (done || linesDeleted)
                calcTextSize();

            applySingleLineAutoFillToFinalLine();
        }

        if (this._onPostLayout)
            this._onPostLayout();

        //处理水平对齐
        let align = this._textStyle.align == "center" ? 1 : (this._textStyle.align == "right" ? 2 : 0);
        if (align != 0 && this._isWidthSet) {
            let rectWidth = this._width - padding[3] - padding[1];
            for (let line of this._lines) {
                let offsetX = 0;
                if (align == 1)
                    offsetX = Math.floor((rectWidth - line.width) * 0.5);
                else if (align == 2)
                    offsetX = rectWidth - line.width;

                if (offsetX > 0)
                    line.x = offsetX;
            }
        }

        //处理垂直对齐
        if (this._isHeightSet && this._textHeight < this._height) {
            let offsetY = 0;
            if (this._textStyle.valign === "middle")
                offsetY = Math.floor((this._height - this._textHeight) * 0.5);
            else if (this._textStyle.valign === "bottom")
                offsetY = this._height - this._textHeight;

            if (offsetY > 0) {
                for (let line of this._lines) {
                    line.y += offsetY;
                }
            }
        }

        if (this._overflow == Text.SCROLL
            && (this._isWidthSet && this._textWidth > this._width || this._isHeightSet && this._textHeight > this._height)) {
            if (!this._scrollPos)
                this._scrollPos = new Point(0, 0);
            else {
                let maxScrollX = this.maxScrollX;
                let maxScrollY = this.maxScrollY;
                if (this._scrollPos.x > maxScrollX)
                    this._scrollPos.x = maxScrollX;
                if (this._scrollPos.y > maxScrollY)
                    this._scrollPos.y = maxScrollY;
            }
        }
        else
            this._scrollPos = null;

        if (this._objContainer) {
            this._objContainer.size(this._width, this._height);

            if (this._scrollPos || this._overflow == Text.HIDDEN && this._objContainer.numChildren > 0) {
                if (!this._objContainer.scrollRect)
                    this._objContainer.scrollRect = new Rectangle();
                this._objContainer.scrollRect.setTo(0, 0, this._width, this._height);
            }
            else
                this._objContainer.scrollRect = null;
        }

        this._updatingLayout = false;

        this.renderText();
    }

    /**
     * @en Render the text.
     * @zh 渲染文字。
     */
    protected renderText(): void {
        let graphics = this.graphics;
        if (this._bgDrawCmd)
            this.graphics.removeCmd(this._bgDrawCmd);
        graphics.clear(true);
        this.drawBg();

        let padding = this._padding;
        let paddingLeft = padding[3];
        let paddingTop = padding[0];
        let bfont = this._bitmapFont;
        let scrollPos = this._scrollPos;
        let rectWidth = this._isWidthSet ? this._width : this._textWidth;
        let rectHeight = this._isHeightSet ? this._height : this._textHeight;
        let bottom = rectHeight - padding[2];
        let clipped = this._overflow == Text.HIDDEN || this._overflow == Text.SCROLL;

        if (clipped) {
            graphics.save();
            graphics.clipRect(0, 0, rectWidth, rectHeight);
            this.repaint();
        }

        rectWidth -= (padding[3] + padding[1]);
        rectHeight -= (padding[0] + padding[2]);

        let x = 0, y = 0;
        let lines = this._lines;
        let lineCnt = lines.length;
        let curLink: HtmlLink;
        let linkStartX: number;
        for (let i = 0; i < lineCnt; i++) {
            let line = lines[i];
            x = paddingLeft + line.x;
            y = paddingTop + line.y;
            if (scrollPos) {
                x -= scrollPos.x;
                y -= scrollPos.y;
            }
            let lineClipped = clipped && ((y + line.height) <= paddingTop || y >= bottom);

            let cmd = line.cmd;
            while (cmd) {
                if (cmd.linkEnd) {
                    if (curLink) {
                        curLink.addRect(linkStartX, y, x + cmd.x + cmd.width - linkStartX, line.height);
                        curLink = null;
                    }
                }

                if (cmd.obj) {
                    cmd.obj.pos(x + cmd.x, y + cmd.y);

                    let element = cmd.obj.element;
                    if (element && element.type == HtmlElementType.Link) {
                        curLink = <HtmlLink>cmd.obj;
                        curLink.resetArea();
                        linkStartX = x + cmd.x;
                    }
                }
                else if (!lineClipped) {
                    if (bfont) {
                        let tx: number = 0;
                        let str = cmd.wt.text;
                        let color = bfont.tint ? cmd.style.color : "#FFFFFF";
                        let scale = Math.floor((bfont.autoScaleSize ? cmd.style.fontSize : bfont.fontSize) * this._fontSizeScale) / bfont.fontSize;
                        for (let i = 0, n = str.length; i < n; i++) {
                            let c = str.charCodeAt(i);
                            let g = bfont.dict[c];
                            if (g) {
                                if (g.texture)
                                    graphics.drawImage(g.texture, x + cmd.x + tx + g.x * scale, y + cmd.y + g.y * scale, g.width * scale, g.height * scale, color);
                                tx += Math.round(g.advance * scale);
                            }
                        }
                    } else {
                        if (cmd.style.stroke)
                            graphics.fillBorderText(cmd.wt, x + cmd.x, y + cmd.y, cmd.ctxFont, cmd.style.color, null, cmd.style.stroke, cmd.style.strokeColor);
                        else
                            graphics.fillText(cmd.wt, x + cmd.x, y + cmd.y, cmd.ctxFont, cmd.style.color, null);
                    }
                }

                if (!lineClipped && cmd.width > 0) {
                    if (cmd.style.underline) {
                        let thickness = Math.max(1, cmd.fontSize / 16);
                        graphics.drawLine(x + cmd.x, y + line.height - thickness, x + cmd.x + cmd.width, y + line.height - thickness, cmd.style.underlineColor || cmd.style.color, thickness);
                    }
                    if (cmd.style.strikethrough) {
                        //画删除线
                        let thickness = Math.max(1, cmd.fontSize / 16);
                        let stx = x + cmd.x;
                        let sty = (y + line.height / 2 - thickness) | 0;
                        let ext = 4;
                        graphics.drawLine(stx - ext, sty, stx + cmd.width + ext, sty, cmd.style.strikethroughColor || cmd.style.color, thickness);
                    }
                }

                cmd = cmd.next;
            }

            if (curLink) {
                curLink.addRect(linkStartX, y, rectWidth - linkStartX + paddingLeft, line.height);
                linkStartX = paddingLeft;
            }
        }

        if (clipped)
            graphics.restore();
    }

    /**
     * @en Draw background
     * @zh 绘制背景
     */
    protected drawBg() {
        let cmd = this._bgDrawCmd;
        if (this._bgColor || this._borderColor) {
            if (!cmd) {
                cmd = new DrawRectCmd();
                cmd.x = cmd.y = 0;
                cmd.width = cmd.height = 1;
                cmd.percent = true;
                this._bgDrawCmd = cmd;
            }
            cmd.fillColor = this._bgColor;
            cmd.lineColor = this._borderColor;
            cmd.lineWidth = this._borderColor ? 1 : 0;

            let cmds = this.graphics.cmds;
            let i = cmds.indexOf(cmd);
            if (i != 0) {
                if (i != -1)
                    cmds.splice(i, 1);
                cmds.unshift(cmd);
                this.graphics.cmds = cmds;
            }
        }
        else if (cmd) {
            this.graphics.removeCmd(cmd);
        }
    }
}
export interface ITextCmd {
    x: number;
    y: number;
    width: number;
    height: number;
    style: TextStyle;
    ctxFont: string;
    fontSize: number;
    wt: WordText;
    obj: IHtmlObject;
    linkEnd: boolean;
    next: ITextCmd;
    prev: ITextCmd;
}

export interface ITextLine {
    x: number;
    y: number;
    height: number;
    width: number;
    cmd: ITextCmd;
    fillWidth: number;
    gapCount: number;
    appliedFillWidth: number;
    softWrap: boolean;
}

const cmdPool: Array<ITextCmd> = [];
const linePool: Array<ITextLine> = [];

function recoverLines(lines: Array<ITextLine>, releaseObjs?: boolean) {
    for (let line of lines) {
        let cmd = line.cmd;
        while (cmd) {
            cleanCmd(cmd, releaseObjs);
            cmdPool.push(cmd);
            cmd = cmd.next;
        }
        line.cmd = null;
    }

    linePool.push(...lines);
    lines.length = 0;
}

function cleanCmd(cmd: ITextCmd, releaseObj: boolean) {
    if (cmd.obj) {
        if (releaseObj) {
            let element = cmd.obj.element;
            if (element) {
                element.obj = null;
                cmd.obj.release();
                Pool.recoverByClass(cmd.obj);
            }
        }
        cmd.obj = null;
    }
    else if (cmd.wt)
        cmd.wt.cleanCache();
}

function getWordBoundaryIndex(text: string, nextChar?: string): number | null {
    if (text.length == 0)
        return 0;

    let testText = text;
    if (nextChar) {
        let ccode = nextChar.charCodeAt(0);
        if (ccode >= 48 && ccode <= 57)
            testText += nextChar;
    }

    let testResult = Text.wordBoundaryTest.exec(testText);
    if (!testResult)
        return null;

    return testResult.index < text.length ? testResult.index : null;
}

let emojiRegex: RegExp = null; // 安卓微信小程序不支持emoji-regex-xs，延迟生成。主要靠应用层覆盖 Text.splitStr
const normalizeCR = /\r\n/g;
const escapeCharsPattern = /\\(\w)/g;
const escapeSequence: any = { "\\n": "\n", "\\t": "\t" };
const ellipsisStr = "…";
const maxWordLength = 20;
function getReplaceStr(word: string): string {
    return escapeSequence[word];
}

// 从emoji-regex-xs抄的
function createEmojiRegex() {
    const r = String.raw;
    const e = r`\p{Emoji}(?:\p{EMod}|[\u{E0020}-\u{E007E}]+\u{E007F}|\uFE0F?\u20E3?)`;
    return new RegExp(r`\p{RI}{2}|(?![#*\d](?!\uFE0F?\u20E3))${e}(?:\u200D${e})*`, 'gu');
}

function defaultSplitStr(text: string): string[] {
    // 可以考虑使用浏览器标准，只有现代浏览器支持
    // if (typeof (Intl) == "object" && typeof (Intl.Segmenter) == "function") {
    //     const segmenter = new Intl.Segmenter(undefined, { granularity: 'grapheme' });

    //     // 使用分段器
    //     const segments = segmenter.segment(text);

    //     // 转换为数组
    //     const result = Array.from(segments).map(s => s.segment);
    //     return result;
    // }
    if (emojiRegex == null) {
        emojiRegex = createEmojiRegex();
    }
    const arrCh: string[] = [];
    let pos = 0;
    text.replace(emojiRegex, function (match, offset) {
        if (pos < offset) {
            const tmp = text.substring(pos, offset);
            arrCh.push(...tmp);
        };
        arrCh.push(match);
        pos = offset + match.length;
        return match; // 返回原值，不改变字符串
    });
    if (pos < text.length) {
        const tmp = text.substring(pos);
        arrCh.push(...tmp);
    }
    return arrCh;
}
