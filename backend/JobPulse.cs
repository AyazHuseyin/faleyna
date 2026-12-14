// A successful poll counts as progress even when there is no work.
internal sealed class JobPulse(string name)
{
    private long lastWrite;

    internal void Touch()
    {
        var tick = Environment.TickCount64;
        if (lastWrite != 0 && tick - lastWrite < 15000) return;
        try
        {
            File.WriteAllText(Path.Combine(Path.GetTempPath(), "faleyna-pulse-" + name), "");
            lastWrite = tick;
        }
        catch (IOException) { }
        catch (UnauthorizedAccessException) { }
    }
}
