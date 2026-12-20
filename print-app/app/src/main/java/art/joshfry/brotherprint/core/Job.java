package art.joshfry.brotherprint.core;

/** What the printer is asked for. Sizes in PostScript points (1/72 in). */
public final class Job {
    public double widthPt = 324, heightPt = 468;   // 4.5 x 6.5 in
    public int dpi = 600;
    public String tray = "manual";                  // manual | tray1 | auto
    public String paper = "thick";                  // plain | thick | thicker
    public String name = "Brother Print";
    public int threshold = 160;                     // grey below this prints black
    public String ippSource = "manual";             // IPP media-source keyword
    public String ippType = "stationery-heavyweight"; // IPP media-type keyword

    public int widthPx() { return (int) Math.round(widthPt * dpi / 72.0); }
    public int heightPx() { return (int) Math.round(heightPt * dpi / 72.0); }

    /** hundredths of a millimetre, as IPP media-size wants */
    public int widthHmm() { return (int) Math.round(widthPt / 72.0 * 2540); }
    public int heightHmm() { return (int) Math.round(heightPt / 72.0 * 2540); }

    public interface Progress { void page(int done, int total) throws Exception; }
}
