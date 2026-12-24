// Fire, gas and smoke made of soft tongues that noise eats away (PuffBrush): one mesh per camera layer. uv.xy runs
// from -1 to 1 with y along the flight, uv.z is the age 0 … 1, uv.w a seed; the vertex colour carries the heat (r),
// whether it is a flame with a tip (g), the strength (b) and how much it covers what is behind it (a); uv2 the row of
// colours, the height above the ground and the time of the flow.
Shader "GSG/Flame"
{
    SubShader
    {
        Tags { "Queue"="Transparent+24" "RenderType"="Transparent" "RenderPipeline"="UniversalPipeline" "IgnoreProjector"="True" }
        Blend One OneMinusSrcAlpha
        ZWrite Off
        Cull Off

        Pass
        {
            Tags { "LightMode"="UniversalForward" }

            HLSLPROGRAM
            #pragma vertex Vert
            #pragma fragment Frag
            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Core.hlsl"

            TEXTURE2D(_GSGNoise); SAMPLER(sampler_GSGNoise);
            // Five colours for each kind, from the cold rim to the hot core.
            float4 _GSGRamp[40];

            struct Attributes { float4 positionOS : POSITION; float4 color : COLOR; float4 uv : TEXCOORD0; float4 more : TEXCOORD1; };
            struct Varyings { float4 positionCS : SV_POSITION; float4 look : COLOR; float4 uv : TEXCOORD0; float4 more : TEXCOORD1; };

            Varyings Vert(Attributes i)
            {
                Varyings o;
                o.positionCS = TransformObjectToHClip(i.positionOS.xyz);
                o.look = i.color; o.uv = i.uv; o.more = i.more;
                return o;
            }

            half4 Frag(Varyings i) : SV_Target
            {
                float2 at = i.uv.xy; float age = i.uv.z, seed = i.uv.w, tip = i.look.g, flow = i.more.z;
                float2 q = at * .21 + float2(frac(seed * 7.13), frac(seed * 3.71));
                float n = SAMPLE_TEXTURE2D(_GSGNoise, sampler_GSGNoise, q + float2(0, -age * .30 * tip - flow * .03)).r * .6 + SAMPLE_TEXTURE2D(_GSGNoise, sampler_GSGNoise, q * 2.4 + float2(flow * .02, -age * .7 * tip)).r * .4;
                float body = 1. - length(float2(at.x * (1. + tip * (at.y * .6 + .22)), at.y + tip * .10));
                float d = body * 1.15 + (n - .5) * 1.5 - age * age * 1.15;
                float a = smoothstep(.02, lerp(.55, .26, tip), d) * smoothstep(0., .22, body) * smoothstep(0., .10, age) * smoothstep(0., .07, i.more.y);
                clip(a - .004);
                float heat = saturate(lerp(.42 + at.y * .22 + (n - .5) * 1.5 + d * .12, d * 1.35 * i.look.r * (1.25 - age), tip)) * 4.;
                int row = (int)(i.more.x + .5) * 5;
                float3 c = lerp(_GSGRamp[row].rgb, _GSGRamp[row + 1].rgb, min(heat, 1.));
                c = lerp(c, _GSGRamp[row + 2].rgb, saturate(heat - 1.)); c = lerp(c, _GSGRamp[row + 3].rgb, saturate(heat - 2.)); c = lerp(c, _GSGRamp[row + 4].rgb, saturate(heat - 3.));
                a *= i.look.b;
                return half4(c * a, a * i.look.a);
            }
            ENDHLSL
        }
    }
    FallBack Off
}
