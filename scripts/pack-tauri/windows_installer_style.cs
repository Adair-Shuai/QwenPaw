// Shared by the portable installer, single-file installer and update assistant.
// Keep this source compatible with the Windows .NET Framework compiler.
using System;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Windows.Forms;

internal sealed class InstallerStyle
{
    public readonly Color Paper, Ink, Muted, Line, Accent, OnAccent, Hover, Pressed, Soft, Error;
    public readonly bool Contrast;

    public InstallerStyle(bool dark, bool contrast)
    {
        Contrast = contrast;
        Paper = contrast ? SystemColors.Window : Hex(dark ? 0x171F22 : 0xFFFFFF);
        Ink = contrast ? SystemColors.WindowText : Hex(dark ? 0xF1F6F5 : 0x142628);
        Muted = contrast ? Ink : Hex(dark ? 0xAABDBF : 0x576B70);
        Line = contrast ? Ink : Hex(dark ? 0x435456 : 0xD4DEDF);
        Accent = contrast ? SystemColors.Highlight : Hex(dark ? 0x6CDECB : 0x087668);
        OnAccent = contrast ? SystemColors.HighlightText : Hex(dark ? 0x0F2D2A : 0xFFFFFF);
        Hover = contrast ? Accent : Hex(dark ? 0x92EDDF : 0x076657);
        Pressed = contrast ? Accent : Hex(dark ? 0x55C4B3 : 0x055448);
        Soft = contrast ? Paper : Hex(dark ? 0x223034 : 0xF2F7F6);
        Error = contrast ? Ink : Hex(dark ? 0xFFA599 : 0xB53C30);
    }

    private static Color Hex(int rgb) { return Color.FromArgb(unchecked((int)0xFF000000) | rgb); }

    public static bool WindowsDark()
    {
        try
        {
            return object.Equals(Microsoft.Win32.Registry.GetValue(
                @"HKEY_CURRENT_USER\Software\Microsoft\Windows\CurrentVersion\Themes\Personalize",
                "AppsUseLightTheme", 1), 0);
        }
        catch (System.Security.SecurityException) { return false; }
        catch (UnauthorizedAccessException) { return false; }
    }

    public static Font BodyFont() { return new Font("Microsoft YaHei UI", 9.75f); }
    public static Font HeadingFont() { return new Font("Microsoft YaHei UI", 16f, FontStyle.Bold); }

    public void Apply(Control root)
    {
        var rail = root as Sidebar;
        var link = root as LinkLabel;
        var button = root as ActionButton;
        var option = root as Option;
        string role = root.Tag as string;
        root.BackColor = role == "rule" ? Line : role == "surface" ? Soft : Paper;
        root.ForeColor = role == "muted" ? Muted : role == "error" ? Error :
            (role == "accent" && !Contrast ? Accent : Ink);
        if (rail != null) rail.SetStyleColors(this);
        if (link != null)
        {
            link.LinkBehavior = LinkBehavior.HoverUnderline;
            link.LinkColor = link.VisitedLinkColor = Contrast ? Ink : Accent;
            link.ActiveLinkColor = Contrast ? Ink : Pressed;
        }
        if (button != null) button.SetStyleColors(this);
        if (option != null) option.Theme = this;
        if (root is PathField) ((PathField)root).Theme = this;
        if (root is Progress)
        {
            root.ForeColor = Accent;
            root.BackColor = Contrast ? Paper : Line;
        }
        foreach (Control item in root.Controls) Apply(item);
        root.Invalidate();
    }

    private static GraphicsPath Round(RectangleF rect, float radius)
    {
        var shape = new GraphicsPath();
        float d = Math.Min(radius * 2, Math.Min(rect.Width, rect.Height));
        shape.AddArc(rect.Left, rect.Top, d, d, 180, 90);
        shape.AddArc(rect.Right - d, rect.Top, d, d, 270, 90);
        shape.AddArc(rect.Right - d, rect.Bottom - d, d, d, 0, 90);
        shape.AddArc(rect.Left, rect.Bottom - d, d, d, 90, 90);
        shape.CloseFigure();
        return shape;
    }

    private static void Check(Graphics g, Color color, float x, float y, float scale)
    {
        using (var pen = new Pen(color, 1.8f * scale))
        {
            pen.StartCap = pen.EndCap = LineCap.Round;
            pen.LineJoin = LineJoin.Round;
            g.DrawLines(pen, new[] { new PointF(x - 4 * scale, y), new PointF(x - scale, y + 3 * scale),
                new PointF(x + 4.5f * scale, y - 3 * scale) });
        }
    }

    internal sealed class Sidebar : Control
    {
        private readonly string[] labels;
        private readonly Icon logo;
        private bool contrast;
        private int step;
        public int Step
        {
            get { return step; }
            set { step = value; AccessibleName = "UGSci  " + labels[value]; Invalidate(); }
        }

        public Sidebar(Icon icon, params string[] steps)
        {
            logo = icon; labels = steps; Step = 0;
            Name = "sidebar"; Width = 160; Dock = DockStyle.Left;
            SetStyle(ControlStyles.OptimizedDoubleBuffer | ControlStyles.AllPaintingInWmPaint |
                ControlStyles.UserPaint | ControlStyles.ResizeRedraw, true);
        }

        public void SetStyleColors(InstallerStyle theme)
        {
            contrast = theme.Contrast;
            BackColor = contrast ? theme.Paper : Hex(0x103336);
            ForeColor = contrast ? theme.Ink : Color.White;
        }

        // Section contours stay below the steps, including on short displays.
        private void DrawContours(Graphics g, float height)
        {
            if (contrast || height < 268) return;
            g.TranslateTransform(0, height);
            g.ScaleTransform(1, Math.Min(1, (height - 242) / 178f));
            for (int i = 0; i < 31; i++)
            {
                float dy = i * 7f;
                float crest = (float)Math.Sin(i * 0.14) * 17;
                using (var path = new GraphicsPath())
                {
                    path.AddBezier(-10, -110 + dy, 36 + crest, -184 + dy, 52, -66 + dy - crest, 106, -118 + dy);
                    path.AddBezier(106, -118 + dy, 134, -145 + dy + crest, 137, -165 + dy, 177, -165 + dy);
                    using (var line = new Pen(Color.FromArgb(i % 5 == 0 ? 115 : 50, 105, 224, 201), i % 5 == 0 ? 1.1f : .75f))
                        g.DrawPath(line, path);
                }
            }
        }

        protected override void OnPaint(PaintEventArgs e)
        {
            Graphics g = e.Graphics;
            float s = Width / 160f;
            if (s <= 0) return;
            g.Clear(BackColor);
            // DrawIcon uses device pixels and does not follow the GDI+ transform.
            if (logo != null) g.DrawIcon(logo, new Rectangle((int)Math.Round(22 * s), (int)Math.Round(27 * s),
                (int)Math.Round(30 * s), (int)Math.Round(30 * s)));
            g.ScaleTransform(s, s);
            g.SmoothingMode = SmoothingMode.AntiAlias;
            g.InterpolationMode = InterpolationMode.HighQualityBicubic;
            Color active = contrast ? SystemColors.Highlight : Hex(0x7BE1C9);
            Color activeInk = contrast ? SystemColors.HighlightText : Hex(0x103336);
            Color inactive = contrast ? ForeColor : Hex(0xBAD1CF);
            Color connector = contrast ? ForeColor : Hex(0x4A7170);
            using (var brand = new Font("Segoe UI", 21, FontStyle.Bold, GraphicsUnit.Pixel))
            using (var number = new Font("Segoe UI", 12, FontStyle.Bold, GraphicsUnit.Pixel))
            using (var text = new Font(Font.FontFamily, 13, FontStyle.Regular, GraphicsUnit.Pixel))
            using (var current = new Font(Font.FontFamily, 13, FontStyle.Bold, GraphicsUnit.Pixel))
            using (var white = new SolidBrush(ForeColor))
            using (var dim = new SolidBrush(inactive))
            using (var marked = new SolidBrush(active))
            using (var onMarked = new SolidBrush(activeInk))
            using (var line = new Pen(connector))
            using (var center = new StringFormat { Alignment = StringAlignment.Center, LineAlignment = StringAlignment.Center })
            using (var left = new StringFormat { LineAlignment = StringAlignment.Center })
            {
                g.DrawString("UGSci", brand, white, new RectangleF(58, 22, 95, 39), left);
                int gap = Math.Min(55, Math.Max(34, ((int)(Height / s) - 134) / 2));
                for (int i = 0; i < labels.Length; i++)
                {
                    int y = 115 + i * gap;
                    if (i > 0) g.DrawLine(line, 34, y - gap + 15, 34, y - 15);
                    if (i <= Step) g.FillEllipse(marked, 23, y - 11, 22, 22);
                    else g.DrawEllipse(line, 23, y - 11, 22, 22);
                    if (i < Step) Check(g, activeInk, 34, y, 1.1f);
                    else g.DrawString((i + 1).ToString(), number, i == Step ? onMarked : dim,
                        new RectangleF(22, y - 12, 24, 23), center);
                    g.DrawString(labels[i], i == Step ? current : text, i == Step ? white : dim,
                        new RectangleF(54, y - 15, 105, 30), left);
                }
            }
            DrawContours(g, Height / s);
        }
    }

    internal sealed class Progress : Control
    {
        private int value;
        public int Minimum { get { return 0; } }
        public int Maximum { get { return 100; } }
        public int Value {
            get { return value; }
            set { this.value = Math.Max(0, Math.Min(100, value)); AccessibleDescription = this.value + "%"; Invalidate(); }
        }
        public Progress()
        {
            SetStyle(ControlStyles.UserPaint | ControlStyles.AllPaintingInWmPaint |
                ControlStyles.OptimizedDoubleBuffer | ControlStyles.ResizeRedraw, true);
            AccessibleRole = AccessibleRole.ProgressBar;
            Height = 8;
        }
        protected override void OnPaint(PaintEventArgs e)
        {
            var g = e.Graphics;
            g.Clear(Parent.BackColor);
            g.SmoothingMode = SmoothingMode.AntiAlias;
            using (var track = Round(ClientRectangle, Height / 2f))
            using (var fill = new SolidBrush(BackColor))
            using (var bar = new SolidBrush(ForeColor))
            {
                g.FillPath(fill, track);
                if (SystemInformation.HighContrast) g.DrawPath(SystemPens.WindowText, track);
                if (value > 0)
                using (var done = Round(new RectangleF(0, 0, Width * value / 100f, Height), Height / 2f))
                    g.FillPath(bar, done);
            }
        }
    }

    internal sealed class ActionButton : Button
    {
        private InstallerStyle theme;
        private bool over, down;
        public bool Primary { get; set; }
        public bool Quiet { get; set; }
        public ActionButton()
        {
            FlatStyle = FlatStyle.Flat;
            FlatAppearance.BorderSize = 0;
            UseVisualStyleBackColor = false;
            SetStyle(ControlStyles.OptimizedDoubleBuffer | ControlStyles.ResizeRedraw, true);
        }

        public void SetStyleColors(InstallerStyle colors)
        {
            theme = colors;
            ForeColor = Primary ? theme.OnAccent : Quiet && !theme.Contrast ? theme.Accent : theme.Ink;
            BackColor = Primary ? theme.Accent : theme.Paper;
        }
        protected override void OnMouseEnter(EventArgs e) { base.OnMouseEnter(e); over = true; Invalidate(); }
        protected override void OnMouseLeave(EventArgs e) { base.OnMouseLeave(e); over = down = false; Invalidate(); }
        protected override void OnMouseDown(MouseEventArgs e) { base.OnMouseDown(e); down = e.Button == MouseButtons.Left; Invalidate(); }
        protected override void OnMouseUp(MouseEventArgs e) { base.OnMouseUp(e); down = false; Invalidate(); }
        protected override void OnPaint(PaintEventArgs e)
        {
            if (theme == null || theme.Contrast) { base.OnPaint(e); return; }
            var g = e.Graphics;
            g.SmoothingMode = SmoothingMode.AntiAlias;
            g.Clear(Parent.BackColor);
            if (Quiet)
            {
                TextRenderer.DrawText(g, Text, Font, ClientRectangle, over ? theme.Pressed : ForeColor,
                    TextFormatFlags.Left | TextFormatFlags.VerticalCenter | TextFormatFlags.SingleLine);
                if (Focused && ShowFocusCues) ControlPaint.DrawFocusRectangle(g, ClientRectangle);
                return;
            }
            Color face = !Enabled ? theme.Soft : Primary ? (down ? theme.Pressed : over ? theme.Hover : BackColor) :
                (down ? theme.Line : over ? theme.Soft : BackColor);
            Color ink = Enabled ? ForeColor : theme.Muted;
            using (var shape = Round(new RectangleF(.5f, .5f, Width - 1, Height - 1), Height * .19f))
            using (var brush = new SolidBrush(face))
            using (var edge = new Pen(over && Enabled ? theme.Accent : theme.Line))
            {
                g.FillPath(brush, shape);
                if (!Primary) g.DrawPath(edge, shape);
            }
            TextRenderer.DrawText(g, Text, Font, ClientRectangle, ink,
                TextFormatFlags.VerticalCenter | TextFormatFlags.HorizontalCenter | TextFormatFlags.SingleLine);
            if (Focused && ShowFocusCues)
            using (var focus = Round(new RectangleF(3.5f, 3.5f, Width - 7, Height - 7), Height * .13f))
            using (var focusEdge = new Pen(Color.FromArgb(175, ink)))
                g.DrawPath(focusEdge, focus);
        }
    }

    internal sealed class PathField : Panel
    {
        private readonly TextBox input;
        public InstallerStyle Theme;
        public PathField(TextBox editor)
        {
            input = editor;
            DoubleBuffered = true;
            input.BorderStyle = BorderStyle.None;
            input.GotFocus += delegate { Invalidate(); };
            input.LostFocus += delegate { Invalidate(); };
            Controls.Add(input);
        }
        protected override void OnLayout(LayoutEventArgs e)
        {
            base.OnLayout(e);
            if (input == null) return;
            int padding = Height / 3;
            input.SetBounds(padding, (Height - input.PreferredHeight) / 2, Math.Max(1, Width - 2 * padding), input.PreferredHeight);
            Invalidate();
        }
        protected override void OnPaint(PaintEventArgs e)
        {
            if (Theme == null) return;
            float stroke = input.Focused ? 2 : 1;
            e.Graphics.SmoothingMode = SmoothingMode.AntiAlias;
            using (var edge = new Pen(input.Focused ? Theme.Accent : Theme.Line, stroke))
            using (var path = Round(new RectangleF(stroke / 2, stroke / 2, Width - stroke, Height - stroke), Height * .18f))
                e.Graphics.DrawPath(edge, path);
        }
    }

    internal sealed class CompletionMark : Control
    {
        public CompletionMark() { Tag = "accent"; DoubleBuffered = true; }
        protected override void OnPaint(PaintEventArgs e)
        {
            var g = e.Graphics;
            g.SmoothingMode = SmoothingMode.AntiAlias;
            using (var fill = new SolidBrush(ForeColor)) g.FillEllipse(fill, 0, 0, Width - 1, Height - 1);
            Check(g, BackColor, Width / 2f, Height / 2f, Height / 23f);
        }
    }

    internal sealed class Option : CheckBox
    {
        public InstallerStyle Theme;
        public Option() { AutoSize = false; FlatStyle = FlatStyle.Flat; DoubleBuffered = true; }
        protected override void OnPaint(PaintEventArgs e)
        {
            if (Theme == null || Theme.Contrast) { base.OnPaint(e); return; }
            var g = e.Graphics;
            g.Clear(BackColor);
            g.SmoothingMode = SmoothingMode.AntiAlias;
            float s = Height / 30f;
            var edgeColor = Enabled ? Theme.Accent : Theme.Muted;
            using (var shape = Round(new RectangleF(.5f * s, 7.5f * s, 15 * s, 15 * s), 3 * s))
            using (var line = new Pen(edgeColor, Math.Max(1, s)))
            using (var brush = new SolidBrush(edgeColor))
            {
                if (Checked) { g.FillPath(brush, shape); Check(g, Theme.OnAccent, 8 * s, 15 * s, s); }
                else g.DrawPath(line, shape);
            }
            var bounds = Rectangle.FromLTRB((int)(23 * s), 0, Width, Height);
            TextRenderer.DrawText(g, Text, Font, bounds, Enabled ? ForeColor : Theme.Muted,
                TextFormatFlags.Left | TextFormatFlags.VerticalCenter | TextFormatFlags.SingleLine);
            if (Focused && ShowFocusCues) ControlPaint.DrawFocusRectangle(g, bounds);
        }
    }
}
