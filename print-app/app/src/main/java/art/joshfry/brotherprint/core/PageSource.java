package art.joshfry.brotherprint.core;

/** One printed page as grey pixels at the job's dpi, read in bands from top to bottom. */
public interface PageSource {
    int width();
    int height();
    /** Fill gray[(row - y0) * width + x] for rows y0 .. y0 + rows - 1. 0 = black, 255 = white. */
    void band(int y0, int rows, byte[] gray) throws Exception;
    /** Called once the writer is done with this page. */
    void close();
}
