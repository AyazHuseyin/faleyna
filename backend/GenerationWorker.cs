using Npgsql;
using System.Text.Json;

internal sealed class GenerationWorker(NpgsqlDataSource db, ReadingRouter provider, ILogger<GenerationWorker> log) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken ct)
    {
        var pulse = new JobPulse("generation");
        while(!ct.IsCancellationRequested){
            try {
                var processed = await ProcessOne(ct);
                pulse.Touch();
                if(!processed) await Task.Delay(TimeSpan.FromSeconds(5),ct);
            } catch(Exception ex) when(!ct.IsCancellationRequested && ex is NpgsqlException or HttpRequestException or OperationCanceledException){
                // The current lease expires; maintenance retries or refunds after its attempt limit.
                log.LogWarning("Yorum üretimi geçici olarak durdu.");
                await Task.Delay(TimeSpan.FromSeconds(10),ct);
            }
        }
    }
    private async Task<bool> ProcessOne(CancellationToken ct)
    {
        Guid job,token;
        await using(var claim=db.CreateCommand("SELECT id,lease_token FROM app.claim_generation()"))
        await using(var row=await claim.ExecuteReaderAsync(ct)){
            if(!await row.ReadAsync(ct))return false;
            job=row.GetGuid(0);token=row.GetGuid(1);
        }
        ReadingMaterial? input=null;
        await using(var query=db.CreateCommand("SELECT kind,advisor,quote_amount,version,template,note,cards,chart::text FROM app.generation_job_context($1,$2)")){
            query.Parameters.AddWithValue(job);query.Parameters.AddWithValue(token);
            await using var row=await query.ExecuteReaderAsync(ct);
            if(await row.ReadAsync(ct))input=new(
                row.GetString(0),
                row.GetInt32(3),
                row.GetString(4),
                row.IsDBNull(5)?null:row.GetString(5),
                row.GetFieldValue<string[]>(6),
                row.IsDBNull(7)?null:JsonSerializer.Deserialize<JsonElement>(row.GetString(7)),
                null,
                row.GetInt64(2),
                row.IsDBNull(1)?null:row.GetString(1));
        }
        if(input?.Kind is "coffee" or "palm"){
            await using var query=db.CreateCommand("SELECT * FROM app.generation_photos($1,$2)");
            query.Parameters.AddWithValue(job); query.Parameters.AddWithValue(token);
            await using var rows=await query.ExecuteReaderAsync(ct);
            var photos=new List<byte[]>();
            while(await rows.ReadAsync(ct))photos.Add(rows.GetFieldValue<byte[]>(0));
            input=input with {Photos=photos.ToArray()};
        }
        var result=input is null?null:await provider.Read(input,ct);
        await using var finish=db.CreateCommand("SELECT app.finish_generation($1,$2,$3::jsonb)");
        finish.Parameters.AddWithValue(job); finish.Parameters.AddWithValue(token);
        finish.Parameters.Add(new NpgsqlParameter{NpgsqlDbType=NpgsqlTypes.NpgsqlDbType.Text,
            Value=result is null?DBNull.Value:JsonSerializer.Serialize(result,JsonSerializerOptions.Web)});
        await finish.ExecuteScalarAsync(ct);
        return true;
    }
}
